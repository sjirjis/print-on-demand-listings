// Original sample artwork and product mockups, drawn as SVG.
const F = "font-family=\"'Bricolage Grotesque', 'Arial Black', sans-serif\" font-weight=\"800\" text-anchor=\"middle\"";

const leaf = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C-52-18-62-86 0-128 62-86 52-18 0 0Z" fill="#1f7a55"/><path d="M0 4V-108M0-30-30-52M0-30 30-52M0-62-26-84M0-62 26-84" stroke="#f3efe2" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;

export const DESIGNS = [
  { id: 'tide', title: 'Slow Tides', short: 'tide', phrase: 'Retro Sunset Wave Art',
    blurb: 'a warm retro sunset over rolling blue water, for people who are happiest near the shore.',
    tags: ['beach lover gift', 'retro sunset', 'ocean wave art', 'coastal style', 'surf vibes'],
    extra: ['summer gift', 'sea lover', 'beach house gift', 'vintage beach'],
    svg: `<circle cx="200" cy="200" r="190" fill="#fdf0d5"/><path d="M80 214a120 120 0 0 1 240 0Z" fill="#f4772e"/><path d="M92 176h216M84 196h232" stroke="#fdf0d5" stroke-width="7"/>
<path d="M28 214q43-34 86 0t86 0 86 0 86 0v24H28Z" fill="#1b998b"/><path d="M34 250q42-30 83 0t83 0 83 0 83 0v26H44Z" fill="#14746f"/><path d="M62 296q35-24 69 0t69 0 69 0 69 0l-20 28H82Z" fill="#1d3557"/>
<text x="200" y="88" ${F} font-size="40" fill="#1d3557">SLOW TIDES</text><text x="200" y="356" ${F} font-size="22" fill="#d1495b">SALT AIR CLUB</text>` },
  { id: 'plant', title: 'Plant Parent Club', short: 'plant', phrase: 'Botanical Leaf Art for Plant Lovers',
    blurb: 'three bold leaves in a terracotta pot, a friendly badge for anyone who names their houseplants.',
    tags: ['plant lover gift', 'plant parent', 'botanical art', 'houseplant lover', 'garden gift'],
    extra: ['plant mom gift', 'plant dad gift', 'leaf design', 'green thumb'],
    svg: `<circle cx="200" cy="200" r="190" fill="#f3efe2"/>${leaf(200, 250, 0, 1.15)}${leaf(186, 254, -52, 0.92)}${leaf(214, 254, 52, 0.92)}
<path d="M128 244h144l-20 84h-104Z" fill="#c8553d"/><rect x="118" y="232" width="164" height="26" rx="6" fill="#a9442f"/>
<text x="200" y="76" ${F} font-size="30" fill="#14503a">PLANT PARENT</text><text x="200" y="368" ${F} font-size="30" fill="#a9442f">CLUB</text>` },
  { id: 'owl', title: 'Night Owl Coffee', short: 'owl', phrase: 'Funny Coffee Owl for Late Night People',
    blurb: 'a wide awake owl holding a very necessary cup of coffee, under a crescent moon.',
    tags: ['coffee lover gift', 'night owl', 'funny owl art', 'late night club', 'caffeine lover'],
    extra: ['student gift', 'nurse gift', 'owl lover gift', 'night shift gift'],
    svg: `<circle cx="200" cy="200" r="190" fill="#241f4e"/><path d="M318 78a44 44 0 1 0 22 70 56 56 0 0 1-22-70Z" fill="#ffd166"/>
<path d="M112 132 130 92l34 26h72l34-26 18 40c22 66 12 170-88 170s-110-104-88-170Z" fill="#c98a55"/><ellipse cx="200" cy="248" rx="56" ry="48" fill="#f2cf9d"/>
<circle cx="162" cy="164" r="38" fill="#fff8e7"/><circle cx="238" cy="164" r="38" fill="#fff8e7"/><circle cx="166" cy="168" r="17" fill="#241f4e"/><circle cx="234" cy="168" r="17" fill="#241f4e"/><circle cx="172" cy="161" r="6" fill="#fff"/><circle cx="240" cy="161" r="6" fill="#fff"/>
<path d="M186 192h28l-14 24Z" fill="#f4772e"/><path d="M166 238h68v32a34 34 0 0 1-68 0Z" fill="#ef476f"/><path d="M234 246h8a14 14 0 0 1 0 28h-10" stroke="#ef476f" stroke-width="9" fill="none"/>
<text x="200" y="338" ${F} font-size="34" fill="#fff8e7">NIGHT OWL</text><text x="200" y="364" ${F} font-size="18" fill="#ffd166">COFFEE CO.</text>` },
  { id: 'trail', title: 'Trail Mix Society', short: 'hiking', phrase: 'Mountain Hiking Badge for Outdoor Lovers',
    blurb: 'a trail badge with snowy peaks and tall pines, for weekend hikers and snack experts.',
    tags: ['hiking gift', 'mountain art', 'outdoor lover', 'camping gift', 'nature badge'],
    extra: ['hiker gift', 'adventure gift', 'forest design', 'national park fan'],
    svg: `<path d="M200 10 364 104v192L200 390 36 296V104Z" fill="#2f4b3c"/><path d="M200 30 346 114v172L200 370 54 286V114Z" fill="none" stroke="#f6e7c1" stroke-width="5"/>
<circle cx="200" cy="146" r="40" fill="#f4a63b"/><path d="M64 276 158 144l94 132Z" fill="#8fb3a3"/><path d="M158 144l-31 44 18-8 13 14 14-14 17 8Z" fill="#fff"/><path d="M164 276l86-112 86 112Z" fill="#5e8c7a"/><path d="M250 164l-27 35 16-6 11 12 12-12 16 6Z" fill="#fff"/>
<path d="M92 222l22 56h-44ZM120 240l18 40h-36ZM300 226l22 54h-44Z" fill="#16291f"/>
<text x="200" y="96" ${F} font-size="30" fill="#f6e7c1">TRAIL MIX</text><text x="200" y="326" ${F} font-size="28" fill="#f4a63b">SOCIETY</text>` },
];
export const designById = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];

export const artSvg = (id) => `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${designById(id).svg}</svg>`;

const place = (id, x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 400})">${designById(id).svg}</g>`;
const EDGE = 'stroke="#1d1b4d" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"';
const SHAPES = {
  shirt: (hex, id) => `<path d="M145 52 62 92 24 176l58 28 22-34v186h192V170l22 34 58-28-38-84-83-40c-8 44-102 44-110 0Z" fill="${hex}" ${EDGE}/>${place(id, 135, 138, 130)}`,
  mug: (hex, id) => `<path d="M286 150h26c60 0 60 118 0 118h-30v-30h26c24 0 24-56 0-56h-22Z" fill="${hex}" ${EDGE}/><path d="M78 100h214v200c0 26-22 44-48 44H126c-26 0-48-18-48-44Z" fill="${hex}" ${EDGE}/><ellipse cx="185" cy="100" rx="107" ry="18" fill="#d8d3c6" ${EDGE}/>${place(id, 109, 144, 152)}`,
  tote: (hex, id) => `<path d="M138 156V92c0-72 124-72 124 0v64" fill="none" stroke="${hex}" stroke-width="20"/><path d="M138 156V92c0-72 124-72 124 0v64" fill="none" stroke="#1d1b4d" stroke-opacity=".2" stroke-width="3"/><path d="M76 142h248l18 230H58Z" fill="${hex}" ${EDGE}/>${place(id, 122, 178, 156)}`,
  poster: (hex, id) => `<rect x="84" y="36" width="244" height="344" fill="#000" opacity=".12"/><rect x="76" y="28" width="244" height="344" fill="${hex}" ${EDGE}/>${place(id, 94, 96, 208)}<rect x="170" y="18" width="56" height="22" fill="#ffc233" opacity=".85" transform="rotate(-3 198 29)"/>`,
};
export const mockupSvg = (product, hex, design, label) =>
  `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${SHAPES[product](hex, design)}</svg>`;
