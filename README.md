# delete_explainer

An open playground that shows what happens inside a computer when you delete a file.

```
npm install
npm run dev      # work on it
npm test         # check the simulated drive
npm run build    # make the finished site in dist/
```

- `src/drive.js` is the simulated drive, and it decides what is saved, freed and replaced.
- `src/scene.js` draws the live picture, with `hardware.js` for the two drives and `rope.js` for the threads.
- `src/main.js` holds the playground, the other pages and their controls.
- `src/ideas.js` lists the open questions to try and works out when one is answered.
- `src/guide.js` is the small label beside the mouse.
- `src/photos.js` lists the photos, whose files are in `public/img`.
