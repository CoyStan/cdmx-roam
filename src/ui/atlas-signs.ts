// Small solids cut from the skyline. Keep them legible at 24 px, like
// the letterpress vignettes next to an entry in a pocket street index.
const stops: Record<string, string> = {
  angel: "M19 2a2 2 0 1 0 .1 0M18 7 7 2l3 6 6 3-3 6h12l-3-6 7-3 3-6-11 5Zm-3 12h9v3h-2v9h4v3h4v3H9v-3h4v-3h4v-9h-2Z",
  torres: "M3 36V13L17 4v32H13V12l-6 4v20Zm17 0V2l10 5v16h-3V10l-3-1v27Zm7 0v-9l10-6v15Z",
  chapultepec: "M2 35v-9h4v-8h3v-3h19V8h-1V6h3V3h1v3h4V4h2v5h-1v16h2v10Zm9-3h3v-9h-3Zm6 0h3v-9h-3Zm6 0h3v-9h-3Zm7-15h3v-6h-3Z",
  mexico: "M2 34v-3h5V15H2v-4l14-4v4l-5 2v18h4V6h10v25h4V13l-5-2V7l14 4v4h-5v16h5v3Zm16-3h4V10h-4Z",
  roma: "M18 5h4v6l11-4c-2 6-7 7-11 8v5l15-4c-1 5-6 9-14 10v4l6 2v3H11v-3l6-2v-4Q6 24 3 16l15 4v-5C11 14 9 12 7 7l11 4Z",
  revolucion: "M7 16Q8 6 18 5V2h4v3q10 1 11 11Zm-3 2h32v4h-2v14h-7v-6a7 7 0 0 0-14 0v6H6V22H4Z",
  bellasartes: "M11 15Q12 7 18 6V3h4v3q6 1 7 9Zm-3 2h24v3l5 2v13H3V22l5-2Zm9 15h6v-6a3 3 0 0 0-6 0Zm-6 0h3v-9h-3Zm15 0h3v-9h-3Z",
  zocalo: "M6 3h2v4l4 5v9l8-6 8 6v-9l4-5V3h2v4l4 5v23H2V12l4-5Zm0 15h3v-5H6Zm25 0h3v-5h-3Zm-14 17h6v-7a3 3 0 0 0-6 0Z",
  polanco: "M3 7Q17 0 35 5C32 14 28 20 35 30L11 34C3 23 9 14 3 7ZM6 36h31v2H6Z",
  wtc: "M12 8h9V3h2v5h4v4h5v24H8V12h4Zm0 7v18h3V15Zm6 0v18h3V15Zm6 0v18h3V15Z",
  coyoacan: "M1 33l4-4c-1-7 1-11 7-14l1-8 6-3-2 8 2 5-4 3 2 9h-3l-3-7-4 10Zm38 0-4-4c1-7-1-11-7-14l-1-8-6-3 2 8-2 5 4 3-2 9h3l3-7 4 10ZM4 34h32v3H4Z",
  unam: "M5 6h30v24h-3v4h5v2H3v-2h5v-4H5Zm6 12 9 9 9-9-9-9Zm5 0 4-4 4 4-4 4Zm-4 12v4h16v-4Z",
  "foto-roma":"M3 12h8l3-5h12l3 5h8v21H3Zm17 1a9 9 0 1 0 .1 0Zm0 4a5 5 0 1 0 .1 0Z",
};

export const atlasSign = (place:string) =>
  '<svg aria-hidden="true" viewBox="0 0 40 40"><path fill="currentColor" fill-rule="evenodd" d="'+stops[place]+'"/></svg>';

export const turnSign = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 21v-9a4 4 0 0 1 4-4h11m-6-6 6 6-6 6"/></svg>';
