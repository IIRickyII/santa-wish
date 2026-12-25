# Dear You

A private letterbox for two people who live apart. Send each other letters, postcards, posters and wishes all year, with photos, GIFs, short videos, stickers and stamps. Each one arrives as a sealed envelope to open.

The page changes its look for Christmas, New Year, Valentine's Day, both birthdays, your first date, your engagement and your wedding day.

It is a plain web page on GitHub Pages with a free Firebase database behind it. There is nothing to build.

## What stays private

- Words, photos, videos, names and dates are encrypted on your phone (AES-256-GCM) before they are saved. The database only holds scrambled data.
- Photos are redrawn before they are sent, which removes the place and camera details stored inside them. GIFs and videos are sent as they are, so a video can still say where it was filmed.
- The key is in your two private links, after the `#`. Browsers never send that part to a server, and it is not in this repository.
- The links also say which database to use. A copy of this repository connects to nothing until its owner makes links of their own.
- When one of you opens something, the other can see that it was opened.

Treat the links like passwords: anyone who has one can read, add and remove everything. If you lose both, nothing can be recovered.

What the database and Google can still see is how many things were sent, when, and roughly how large the photos and videos are.

## Limits

Videos can be up to 20 MB and GIFs up to 8 MB. Firebase's free plan has a storage limit and daily limits. When a daily limit is reached, the page says so and works again the next day. Removing old videos frees space.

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

If the rules change in a later version, run `node setup.mjs --rules` and repeat the deploy command. Your links stay the same.

## Credits

The handwriting is [Nanum Pen Script](https://fonts.google.com/specimen/Nanum+Pen+Script) ([licence](assets/OFL-nanum.txt)) and the poster lettering is [Bagel Fat One](https://fonts.google.com/specimen/Bagel+Fat+One) ([licence](assets/OFL-bagel.txt)). Both use the SIL Open Font License.
