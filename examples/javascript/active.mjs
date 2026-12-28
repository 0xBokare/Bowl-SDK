// Run from Bowl Project or with bowl -a -s active.mjs.
import { Browser } from "@bowl/sdk";

const browser = await Browser.current();
try {
  console.log(await browser.authorizedTab().title());
} finally {
  await browser.disconnect();
}
