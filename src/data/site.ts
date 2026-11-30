// Everything a real roofer would change lives in this file: business details,
// the featured project (photos + copy), services and service area.
// Swap the images in public/img/ for the roofer's own photos, keeping the
// before and after shots framed from the same spot.

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const asset = (path: string) => `${base}${path}`;

export const brand = {
  name: "Ridge & Row",
  fullName: "Ridge & Row Roofing",
  strap: "Slate re-roofing in Leeds and West Yorkshire",
  // Ofcom reserves 0113 496 0000–0999 for drama, so this number can never ring a real line.
  phone: "0113 496 0418",
  phoneHref: "tel:+441134960418",
  email: "hello@ridgeandrow.example",
};

export const stapled = {
  name: "Stapled.",
  url: "https://stapled.co.uk",
};

export const featured = {
  label: "Illustrative project",
  title: "Full slate re-roof on a Victorian stone house",
  place: "Example job, north Leeds",
  before: {
    src: asset("/img/project-before-2000.jpg"),
    srcSmall: asset("/img/project-before-1100.jpg"),
    alt: "Before: the old slate roof from above, with moss, slipped slates held on lead tingles, a missing slate near the chimney and cracked ridge mortar.",
  },
  after: {
    src: asset("/img/project-after-2000.jpg"),
    srcSmall: asset("/img/project-after-1100.jpg"),
    alt: "After: the same roof from the same position, re-covered in even blue-grey natural slate with new ridge tiles, new lead around the chimney and new black gutters.",
  },
  width: 2000,
  height: 1116,
  summary:
    "Decades of patching had run out. Slates were slipping faster than they could be refixed, the old nails had rusted through, and the ridge mortar was letting water in. Repairs would only have moved the problem along a course.",
  steps: [
    { title: "Stripped to the rafters", text: "Old slate, perished felt and battens off, timbers checked and two rotten rafter ends repaired." },
    { title: "New membrane and battens", text: "Breathable underlay laid from the eaves up, then graded battens fixed at the slate gauge." },
    { title: "Slated eaves to ridge", text: "Natural slate, 500 × 250 mm, twice-nailed and laid in broken bond so every joint is covered." },
    { title: "Ridge, lead and gutters", text: "Ridge tiles bedded, chimney flashings renewed in lead, new half-round gutters and downpipe." },
  ],
  spec: [
    ["Roof", "Double-pitch gable, chimney on one gable"],
    ["Slate", "Natural slate, 500 × 250 mm"],
    ["Underlay", "Breathable membrane"],
    ["Lead", "Chimney flashings renewed"],
    ["Rainwater", "New half-round gutters"],
  ] as [string, string][],
};

export const services = {
  main: {
    id: "slate",
    title: "Full slate re-roofs",
    lead: "When a slate roof needs replacing, not another patch.",
    text: "We take the roof back to the rafters, deal with what we find, and rebuild it with new membrane, battens and slate. Sound original slates can be reused where the roof and budget suit it.",
    signs: [
      "Slates slipping on more than one part of the roof",
      "Rusted nails letting go: often called nail sickness",
      "Daylight or damp in the loft, or felt that has perished",
      "A roof held together by lead tingles and past repairs",
    ],
  },
  others: [
    {
      id: "tiled",
      title: "Tiled re-roofs",
      text: "Concrete and clay tile roofs stripped and re-covered, with dry-fix ridges and verges.",
      img: asset("/img/service-tiled.jpg"),
      alt: "A newly re-tiled roof with grey interlocking tiles and a dry-fix ridge.",
    },
    {
      id: "flat",
      title: "Flat roofing",
      text: "Extensions, dormers and garages re-covered in single-ply or other modern systems.",
      img: asset("/img/service-flat.jpg"),
      alt: "A newly finished dark flat roof on a stone extension with a roof light and aluminium trims.",
    },
    {
      id: "repair",
      title: "Repairs",
      text: "Slipped slates, leaks, lead and ridge work, and an honest view on whether repair still makes sense.",
      img: asset("/img/service-repair.jpg"),
      alt: "A gloved hand sliding a replacement slate into a gap in an older slate roof, with a slate ripper beside it.",
    },
  ],
};

export const process = [
  { title: "Survey at the house", text: "We look at the roof from the ground, the loft and, where safe, the roof itself." },
  { title: "Written quote", text: "Itemised, so you can see what is included: scaffold, materials, lead, gutters, waste." },
  { title: "Scaffold and protection", text: "Scaffold up, garden and drive protected, skip or waste plan agreed." },
  { title: "Strip and check", text: "Old covering off and timbers checked before anything new goes on." },
  { title: "Rebuild", text: "Membrane, battens, slate, ridge and lead, in the order you watched above." },
  { title: "Clear up and walk-round", text: "Site cleared, and we take you through photos of the finished work." },
];

export const area = {
  base: "Leeds",
  summary: "Based in Leeds. Working across West Yorkshire and into Harrogate.",
  postcodes: ["LS", "BD", "WF", "HD", "HX", "HG"],
  // approximate positions for the schematic map (0–100 grid, north up)
  towns: [
    { name: "Leeds", x: 58, y: 47, base: true },
    { name: "Bradford", x: 36, y: 49 },
    { name: "Harrogate", x: 57, y: 13 },
    { name: "Wakefield", x: 63, y: 72 },
    { name: "Huddersfield", x: 35, y: 82 },
    { name: "Halifax", x: 24, y: 67 },
    { name: "Otley", x: 42, y: 30 },
    { name: "Wetherby", x: 80, y: 32 },
  ],
};

export const jobTypes = [
  { id: "slate", label: "Full slate re-roof" },
  { id: "tiled", label: "Tiled re-roof" },
  { id: "flat", label: "Flat roof" },
  { id: "repair", label: "Repair or leak" },
  { id: "unsure", label: "Not sure yet" },
];
