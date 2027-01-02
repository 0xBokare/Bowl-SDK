import { Socket } from "node:net";
import {
  Client,
  type ConnectOptions,
  type RequestOptions,
  type Operation,
} from "./client.js";
import { error } from "./errors.js";
import type { Method, Params, Result, ProtocolEvent } from "./generated.js";

export type DOMQuery = Params<"dom.read">;
export type DOMData = Result<"dom.data">;
export type DOMNode = Result<"dom.read">["rows"][number];
export type ElementInfo = Result<"element.info">;
export interface Scan {
  elements: readonly Element[];
  generation: number;
  possiblyTruncated: boolean;
}
export class Browser {
  private constructor(private readonly client: Client) {}
  /** Consume a single active-tab launch. No socket discovery or renewal. */
  static async current(
    capabilities: ConnectOptions["capabilities"] = ["metadata"],
  ): Promise<Browser> {
    if (process.env.BOWL_RUN !== "1") throw error("INVALID_REQUEST");
    delete process.env.BOWL_RUN;
    let raw = "";
    const pipe = new Socket({ fd: 3, readable: true, writable: false });
    pipe.setEncoding("utf8");
    for await (const chunk of pipe) {
      raw += chunk;
      if (raw.length > 8192) throw error("INVALID_REQUEST");
    }
    return this.launch(raw, capabilities);
  }
  private static stages?: Socket;
  static async nextStage(
    capabilities: ConnectOptions["capabilities"] = ["metadata"],
    expectedPath?: string,
  ): Promise<Browser> {
    if (
      expectedPath !== undefined &&
      !/^\/(?!\/)[A-Za-z0-9_./~-]{0,159}$/.test(expectedPath)
    )
      throw error("INVALID_REQUEST");
    if (process.env.BOWL_STAGES !== "1") throw error("INVALID_REQUEST");
    const pipe = (this.stages ??= new Socket({ fd: 4 }));
    if (pipe.destroyed || pipe.listenerCount("data"))
      throw error("INVALID_REQUEST");
    pipe.ref();
    const raw = await new Promise<string>((resolve, reject) => {
      let text = "";
      const cleanup = () => {
        pipe.off("data", read);
        pipe.off("close", fail);
        pipe.off("error", fail);
        pipe.unref();
      };
      const fail = () => {
        cleanup();
        reject(error("INVALID_REQUEST"));
      };
      const read = (chunk: Buffer) => {
        text += chunk.toString();
        if (text.length > 8192) return fail();
        if (text.endsWith("\n")) {
          cleanup();
          resolve(text);
        }
      };
      pipe.on("data", read).once("close", fail).once("error", fail);
      pipe.write(expectedPath ? "next " + expectedPath + "\n" : "next\n");
    });
    return this.launch(raw, capabilities);
  }
  private static async launch(
    raw: string,
    capabilities: ConnectOptions["capabilities"],
  ): Promise<Browser> {
    let ticket: {
      sessionMs?: number;
      socketPath: string;
      instance: string;
      code: string;
    };
    try {
      ticket = JSON.parse(raw);
      if (
        ![ticket.socketPath, ticket.instance, ticket.code].every(
          (value) => typeof value === "string" && value.length > 0,
        )
      )
        throw error("INVALID_REQUEST");
    } catch {
      throw error("INVALID_REQUEST");
    }
    const duration = ticket.sessionMs ?? 300000;
    if (!Number.isInteger(duration) || duration < 100 || duration > 7800000)
      throw error("INVALID_REQUEST");
    return new Browser(
      await Client.connect(
        {
          socketPath: ticket.socketPath,
          instance: ticket.instance,
          credentialProvider: () => ticket.code,
          capabilities,
        },
        duration,
      ),
    );
  }
  static async connect(options: ConnectOptions): Promise<Browser> {
    return new Browser(await Client.connect(options));
  }
  get closed() {
    return this.client.closed;
  }
  request<M extends Method>(
    method: M,
    params: Params<M>,
    options?: RequestOptions,
  ): Promise<Result<M>> {
    return this.client.request(method, params, options);
  }
  start<M extends Method>(
    method: M,
    params: Params<M>,
    options?: RequestOptions,
  ): Operation<M> {
    return this.client.start(method, params, options);
  }
  workflowSupport() {
    return this.request("workflow.support", {});
  }
  private async program(workflowId: string, inputs?: Record<string, string>) {
    if (inputs && Object.keys(inputs).length) {
      const pairs = Object.entries(inputs).map(([name, value]) => ({
        name,
        value,
      }));
      await this.request("workflow.support", { inputsVersion: 1 });
      return { workflowId, inputs: pairs };
    }
    if ((await this.workflowSupport()).version !== 2)
      throw error("UNSUPPORTED_METHOD");
    return { workflowId };
  }
  async validateWorkflow(workflowId: string, inputs?: Record<string, string>) {
    return this.request(
      "workflow.validate",
      await this.program(workflowId, inputs),
    );
  }
  async runWorkflow(
    workflowId: string,
    options?: RequestOptions & { inputs?: Record<string, string> },
  ) {
    const params = await this.program(workflowId, options?.inputs);
    await this.request("workflow.validate", params);
    return this.start("workflow.run", params, options);
  }
  async runBatch(
    workflowId: string,
    records: readonly Record<string, string>[],
    options?: RequestOptions,
  ) {
    await this.request("workflow.batchSupport", {}, options);
    return this.start(
      "workflow.batch",
      { workflowId, records: JSON.stringify(records) },
      options,
    );
  }
  workflowStatus(operation: { id: string }) {
    return this.request("workflow.status", { id: operation.id });
  }
  pauseWorkflow(operation: { id: string }) {
    return this.request("workflow.pause", { id: operation.id });
  }
  resumeWorkflow(operation: { id: string }) {
    return this.request("workflow.resume", { id: operation.id });
  }
  protocolInfo() {
    return this.request("protocol.info", {});
  }
  sessionInfo() {
    return this.request("session.info", {});
  }
  capabilities() {
    return this.request("session.capabilities", {});
  }
  async version() {
    return (await this.request("browser.version", {})).version;
  }
  authorizedTabs() {
    return this.request("tab.listAuthorized", {});
  }
  authorizedTab(): Page {
    return new Page(this);
  }
  subscribe() {
    return this.request("events.subscribe", {});
  }
  unsubscribe() {
    return this.request("events.unsubscribe", {});
  }
  nextEvent(timeoutMs?: number): Promise<ProtocolEvent | null> {
    return this.client.nextEvent(timeoutMs);
  }
  async *events(timeoutMs = 5000): AsyncGenerator<ProtocolEvent> {
    for (;;) {
      const event = await this.nextEvent(timeoutMs);
      if (event === null) return;
      yield event;
    }
  }
  /** Navigate once, then request fresh approval for the exact same-origin path. */
  async navigateStage(
    path: string,
    capabilities: NonNullable<ConnectOptions["capabilities"]>,
  ): Promise<Browser> {
    if (
      process.env.BOWL_STAGES !== "1" ||
      !/^\/(?!\/)[A-Za-z0-9_./~-]{0,159}$/.test(path) ||
      path.split("/").some((part) => part === "." || part === "..")
    )
      throw error("INVALID_REQUEST");
    const page = this.authorizedTab();
    const origin = await page.origin();
    try {
      await page.navigate(origin + path);
    } finally {
      await this.disconnect();
    }
    return Browser.nextStage(capabilities, path);
  }
  disconnect() {
    return this.client.close();
  }
  async [Symbol.asyncDispose]() {
    await this.disconnect();
  }
}
export class Page {
  domSupport(options?: RequestOptions) {
    return this.request("dom.support", {}, options);
  }
  dom(params: DOMQuery = { op: "inspect" }, options?: RequestOptions) {
    return this.request("dom.read", params, options);
  }
  domFind(query: string, offset = 0, options?: RequestOptions) {
    return this.dom({ op: "find", query, offset }, options);
  }
  domData(ref: string, offset = 0, options?: RequestOptions) {
    return this.request("dom.data", { ref, offset }, options);
  }
  async domOne(query: string, options?: RequestOptions): Promise<DOMNode> {
    const { rows, more } = await this.domFind(query, 0, options);
    if (more || rows.length > 1) throw error("AMBIGUOUS_ELEMENT");
    if (!rows[0]) throw error("ELEMENT_NOT_FOUND");
    return rows[0];
  }
  async domCount(
    query: string,
    options?: RequestOptions,
  ): Promise<number | null> {
    const { rows, more } = await this.domFind(query, 0, options);
    return more ? null : rows.length;
  }
  async domAttributes(
    ref: string,
    options?: RequestOptions,
  ): Promise<Record<string, string>> {
    const { rows } = await this.dom({ op: "inspect", ref }, options);
    if (!rows[0]) throw error("ELEMENT_NOT_FOUND");
    return Object.fromEntries(rows[0].attributes.map((a) => [a.key, a.value]));
  }
  domStyle(ref: string, options?: RequestOptions) {
    return this.request("dom.style", { ref }, options);
  }
  domAccessibility(ref: string, options?: RequestOptions) {
    return this.request("dom.accessibility", { ref }, options);
  }
  domHighlight(ref: string, options?: RequestOptions) {
    return this.request("dom.highlight", { ref }, options);
  }
  constructor(private readonly browser: Browser) {}
  request<M extends Method>(
    method: M,
    params: Params<M>,
    options?: RequestOptions,
  ) {
    return this.browser.request(method, params, options);
  }
  async title() {
    return (await this.request("page.title", {})).title;
  }
  async origin() {
    return (await this.request("page.url", {})).url;
  }
  info() {
    return this.request("page.info", {});
  }
  attach(fieldId: string, options?: RequestOptions) {
    return this.request("page.attach", { fieldId }, options);
  }
  download(url: string, options?: RequestOptions) {
    return this.request("page.download", { url }, options);
  }
  async downloadVerified(url: string, options?: RequestOptions) {
    await this.request("page.downloadSupport", {}, options);
    return this.request("page.downloadVerified", { url }, options);
  }
  saveEvidence(
    format: "pdf" | "full" | "element",
    ref?: string,
    options?: RequestOptions,
  ) {
    return this.request(
      "page.save",
      ref ? { format, ref } : { format },
      options,
    );
  }
  evidence(
    format: "html" | "png" | "responses" = "html",
    options?: RequestOptions,
  ) {
    return this.request("page.evidence", { format }, options);
  }
  tabInfo() {
    return this.request("tab.info", {});
  }
  async scan(limit = 50): Promise<Scan> {
    const r = await this.request("page.scan", { limit });
    return {
      elements: r.elements.map((e) => new Element(this, e)),
      generation: r.generation,
      possiblyTruncated: r.possiblyTruncated,
    };
  }
  async elements(offset = 0, limit = 50) {
    return (await this.request("element.list", { offset, limit })).elements.map(
      (e) => new Element(this, e),
    );
  }
  locator(name: string, options: LocatorOptions = {}) {
    return new Locator(this, name, { ...options });
  }
  async findAll(name: string, role?: string) {
    return (
      await this.request("element.find", {
        name,
        ...(role === undefined ? {} : { role }),
      })
    ).elements.map((e) => new Element(this, e));
  }
  async findOne(name: string, role?: string) {
    const rows = await this.findAll(name, role);
    if (rows.length !== 1)
      throw error(rows.length ? "AMBIGUOUS_ELEMENT" : "ELEMENT_NOT_FOUND");
    return rows[0];
  }
  scroll(
    direction: Params<"page.scroll">["direction"],
    options?: RequestOptions,
  ) {
    return this.request("page.scroll", { direction }, options);
  }
  navigate(url: string, options?: RequestOptions) {
    return this.request("page.navigate", { url }, options);
  }
  reload(options?: RequestOptions) {
    return this.request("page.reload", {}, options);
  }
  waitForText(
    text: string,
    options: RequestOptions & { timeoutMs?: number } = {},
  ) {
    return this.request(
      "wait.text",
      { text, timeoutMs: options.timeoutMs ?? 3000 },
      options,
    );
  }
  extractText() {
    return this.request("data.extractText", {});
  }
  extractLinks() {
    return this.request("data.extractLinks", {});
  }
  extractImages() {
    return this.request("data.extractImages", {});
  }
  extractTables() {
    return this.request("data.extractTable", {});
  }
}
export class Element {
  #row: Readonly<ElementInfo>;
  constructor(
    private readonly page: Page,
    info: ElementInfo,
  ) {
    this.#row = Object.freeze({ ...info });
  }
  get ref() {
    return this.#row.ref;
  }
  get name() {
    return this.#row.name;
  }
  get role() {
    return this.#row.role;
  }
  get generation() {
    return this.#row.generation;
  }
  get tag() {
    return this.#row.tag;
  }
  get visible() {
    return this.#row.visible;
  }
  get enabled() {
    return this.#row.enabled;
  }
  get frame() {
    return this.#row.frame;
  }
  info() {
    return this.page.request("element.info", { ref: this.ref });
  }
  async exists() {
    return (await this.page.request("element.exists", { ref: this.ref }))
      .exists;
  }
  click(o?: RequestOptions) {
    return this.page.request("element.click", { ref: this.ref }, o);
  }
  doubleClick(o?: RequestOptions) {
    return this.page.request("element.doubleClick", { ref: this.ref }, o);
  }
  clear(o?: RequestOptions) {
    return this.page.request("element.clear", { ref: this.ref }, o);
  }
  focus(o?: RequestOptions) {
    return this.page.request("element.focus", { ref: this.ref }, o);
  }
  hover(o?: RequestOptions) {
    return this.page.request("element.hover", { ref: this.ref }, o);
  }
  check(o?: RequestOptions) {
    return this.page.request("element.check", { ref: this.ref }, o);
  }
  uncheck(o?: RequestOptions) {
    return this.page.request("element.uncheck", { ref: this.ref }, o);
  }
  highlight(o?: RequestOptions) {
    return this.page.request("element.highlight", { ref: this.ref }, o);
  }
  fill(value: string, o?: RequestOptions) {
    return this.page.request("element.fill", { ref: this.ref, value }, o);
  }
  select(value: string, o?: RequestOptions) {
    return this.page.request("element.select", { ref: this.ref, value }, o);
  }
  press(value: string, o?: RequestOptions) {
    return this.page.request("element.press", { ref: this.ref, value }, o);
  }
  waitVisible(o: RequestOptions & { timeoutMs?: number } = {}) {
    return this.page.request(
      "wait.visible",
      { ref: this.ref, timeoutMs: o.timeoutMs ?? 3000 },
      o,
    );
  }
  waitHidden(o: RequestOptions & { timeoutMs?: number } = {}) {
    return this.page.request(
      "wait.hidden",
      { ref: this.ref, timeoutMs: o.timeoutMs ?? 3000 },
      o,
    );
  }
  waitExists(o: RequestOptions & { timeoutMs?: number } = {}) {
    return this.page.request(
      "wait.exists",
      { ref: this.ref, timeoutMs: o.timeoutMs ?? 3000 },
      o,
    );
  }
  waitEnabled(o: RequestOptions & { timeoutMs?: number } = {}) {
    return this.page.request(
      "wait.enabled",
      { ref: this.ref, timeoutMs: o.timeoutMs ?? 3000 },
      o,
    );
  }
}

export interface LocatorOptions {
  role?: string;
  partial?: boolean;
  ignoreCase?: boolean;
  enabled?: boolean;
}

export class Locator {
  constructor(
    private readonly page: Page,
    private readonly name: string,
    private readonly options: LocatorOptions,
  ) {}
  async preview() {
    if (!this.name || typeof this.name !== "string" || this.name.length > 200)
      throw error("INVALID_REQUEST");
    const scan = await this.page.scan(100);
    if (scan.possiblyTruncated) throw error("RATE_LIMITED");
    const { role, partial, ignoreCase, enabled } = this.options;
    const norm = (s: string) => (ignoreCase ? s.toLowerCase() : s);
    return scan.elements.filter(
      (item) =>
        (role === undefined || item.role === role) &&
        (enabled === undefined || item.enabled === enabled) &&
        (partial
          ? norm(item.name).includes(norm(this.name))
          : norm(item.name) === norm(this.name)),
    );
  }
  async count() {
    return (await this.preview()).length;
  }
  async one(index?: number) {
    const rows = await this.preview();
    if (index === undefined && rows.length > 1)
      throw error("AMBIGUOUS_ELEMENT");
    const i = index ?? 0;
    if (!Number.isInteger(i) || i < 0 || i >= rows.length)
      throw error("ELEMENT_NOT_FOUND");
    return rows[i];
  }
}
