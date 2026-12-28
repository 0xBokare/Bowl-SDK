"""Run from Bowl Project or with bowl -a -s active.py."""

from bowl_sdk import Browser

with Browser.current() as browser:
    print(browser.authorized_tab().title())
