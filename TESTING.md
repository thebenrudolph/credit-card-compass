# Alpha testing guide

Thanks for trying Credit Card Compass. It tells you which of your credit cards earns the most on a purchase. It never asks for card numbers, logins or your name, and nothing leaves your computer.

## Install (about 2 minutes)

1. Download `credit-card-compass-0.4.0.zip` and unzip it. Keep the folder somewhere it won't be deleted, like Documents.
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped folder.
5. Click the puzzle piece in the toolbar and pin **Credit Card Compass**.

A welcome tab opens. Add the cards you carry and pick your everyday default card.

To update to a new build, replace the folder's contents and click the reload arrow on the extension's card in `chrome://extensions`. Your wallet stays.

## Use it for two weeks

At any checkout or cart page, click the Compass icon (or press **Alt+Shift+C**). It reads the cart total and the store, picks a category and shows the best card.

- If it asks what you're buying, pick the closest category. It remembers that store.
- If the category or amount is wrong, fix it in the popup. Tap the store name to change the category.
- Quiet mode (on by default) keeps your default card when switching would earn under $1 and under 1%.

## Report a problem

When the card or category looks wrong, click **Wrong card? Copy details to report it** at the bottom of the popup, then paste it into a message to Ben with one line on what you expected.

The copied details contain the store's web address (no page path), the category, the total, your card list and the ranking. No card numbers, no cart contents and nothing you typed on the page.

Most useful to report:
- The wrong card was recommended, or the earn looks wrong.
- The total was wrong or missing on a checkout page.
- A store was put in the wrong category.

## What it doesn't do yet

- It assumes you haven't hit a card's spending cap this month.
- It predicts the category; the store's bank sets the real one.
- No French interface yet.
