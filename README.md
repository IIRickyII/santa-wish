# Dear Santa

A private wish page for two people. Each of you writes to Santa for a gift of up to £20, and each of you is the other's Santa. You can also ask the other person to make a wish.

It is a plain web page on GitHub Pages with a free Firebase database behind it. There is nothing to build.

## What stays private

- Letters are encrypted on your phone (AES-256-GCM) before they are saved. The database only holds scrambled text.
- The key is in your two private links, after the `#`. Browsers never send that part to a server, and it is not in this repository.
- The links also say which database to use. A copy of this repository connects to nothing until its owner makes links of their own.
- The database accepts new letters in one secret letterbox. Letters can't be changed or deleted from the page.

Treat the links like passwords: anyone who has one can read every letter. If you lose both, the letters can't be recovered.

The £20 limit is checked by the page. The database can't check it, because it can't read the letters.

## Make your own

You need Node 22 or newer and a Google account.

1. Copy this repository and turn on GitHub Pages for the `main` branch.
2. Create a project at [console.firebase.google.com](https://console.firebase.google.com). The free plan is enough.
3. Make your links, using your own project ID and page address:

   ```sh
   node setup.mjs your-project-id https://your-name.github.io/santa-wish/
   ```

4. Create the database and its rules. Change `location` in `firebase.json` first if you are not in the UK:

   ```sh
   npx firebase-tools login
   npx firebase-tools deploy --only firestore --project your-project-id
   ```

5. Open `private/links.txt`. Keep the first link and send the second one to your person.

The `private` folder is ignored by Git. Keep it that way.

## Credits

The handwriting is [Nanum Pen Script](https://fonts.google.com/specimen/Nanum+Pen+Script), under the [SIL Open Font License](assets/OFL.txt).
