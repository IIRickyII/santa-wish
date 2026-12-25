# Dear You

A private letterbox for two people who live apart. Send each other letters, postcards, posters and wishes all year, with a stamp, stickers and up to nine photos, GIFs and videos on each. Each one arrives in a sealed envelope that you can decorate too, and can be downloaded as a picture, a PDF or text.

The page changes its look for Christmas, New Year, Valentine's Day, both birthdays, your first date, your engagement and your wedding day. There are 22 occasions to write for, from "Missing you" to Diwali.

Stickers, stamps, papers, pens and colours come with the page. You can also bring your own: from your photos, by pasting a picture or a link, from free sticker sets, or from free photos. Any picture can become a sticker, a stamp, a background or a photo.

It is a plain web page on GitHub Pages with a free Firebase database behind it. There is nothing to build.

## What stays private

- Words, photos, videos, names and dates are encrypted on your phone (AES-256-GCM) before they are saved. The database only holds scrambled data.
- Photos are redrawn before they are sent, which removes the place and camera details stored inside them. GIFs and videos are sent as they are, so a video can still say where it was filmed.
- The key is in your two private links, after the `#`. Browsers never send that part to a server, and it is not in this repository.
- The links also say which database to use. A copy of this repository connects to nothing until its owner makes links of their own.
- When one of you opens something, the other can see that it was opened.
- Photos are drawn afresh before they are sent, which leaves out hidden details such as where they were taken. GIFs and videos are sent exactly as they are, hidden details included.
- Looking for free stickers or photos sends the word you type to [Iconify](https://iconify.design) or [Wikimedia Commons](https://commons.wikimedia.org). Pasting a link fetches the picture from that website. They can see your internet address, as any website can, but never a letter. What you choose is saved in your own letterbox, so the person who opens it contacts none of them.

Treat the links like passwords: anyone who has one can read, add and remove everything. If you lose both, nothing can be recovered.

What the database and Google can still see is how many things were sent, when, and roughly how large the photos and videos are.

## Limits

The page sets no limit on the number of letters or on the size of photos, GIFs and videos. The free Firebase plan does: it stores 1 GB in total, sends out 10 GB a month and has daily limits. The page tells you how much space is used, and stops before the free 1 GB is full. When a daily limit is reached, it says so and works again the next day.

For more room, download and remove older videos, or move the Firebase project to its paid plan and tick the box under "Us". A phone also needs enough memory to open a very long video.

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

If you change the code, run `node stamp.mjs` before you publish. It gives all files the same version mark, so phones never mix old files with new ones.

If the rules change in a later version, run `node setup.mjs --rules` and repeat the deploy command. Your links stay the same.

## Credits

The fonts all use the SIL Open Font License: Nanum Pen Script ([licence](assets/OFL-nanum.txt)), Bagel Fat One ([licence](assets/OFL-bagel.txt)), Gochi Hand ([licence](assets/OFL-gochi.txt)), Shantell Sans ([licence](assets/OFL-shantell.txt)), Newsreader ([licence](assets/OFL-newsreader.txt)) and Anton ([licence](assets/OFL-anton.txt)).

The free sticker sets are fetched from Iconify when somebody looks for them: withicons and [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT), and [Noto Emoji](https://github.com/googlefonts/noto-emoji) (Apache 2.0). Free photos are the ones on Wikimedia Commons that anyone may use without naming the maker.
