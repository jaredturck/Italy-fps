export type ArchitectureRender = {
  title: string;
  image: string;
  alt: string;
  description: string;
};

export const ARCHITECTURE_RENDERS: ArchitectureRender[] = [
  {
    title: "Smoke prop",
    image: `${import.meta.env.BASE_URL}architecture/smoke-prop-studio.webp`,
    alt: "Stylized sage and amber smoke-themed game prop",
    description: "A decorative exterior model rendered in Blender."
  },
  {
    title: "Italian quarter",
    image: `${import.meta.env.BASE_URL}architecture/quarter-aerial.webp`,
    alt: "Aerial Blender render of the complete Italian quarter",
    description: "The full layout, with terracotta roofs, colorful façades and the central courtyard."
  },
  {
    title: "Courtyard",
    image: `${import.meta.env.BASE_URL}architecture/courtyard-view.webp`,
    alt: "Blender render of the fountain, trees and courtyard walls",
    description: "A closer view of the fountain, planted trees, benches and enclosing walls."
  },
  {
    title: "North palazzo",
    image: `${import.meta.env.BASE_URL}architecture/north-palazzo.webp`,
    alt: "Isolated Blender render of the north palazzo",
    description: "A building with plaster walls, tiled roofing, shutters, balconies and stone trim."
  },
  {
    title: "Courtyard fountain",
    image: `${import.meta.env.BASE_URL}architecture/courtyard-fountain.webp`,
    alt: "Isolated Blender render of the octagonal stone fountain",
    description: "The octagonal basin and tiered stone fountain at the center of the map."
  },
  {
    title: "Courtyard tree",
    image: `${import.meta.env.BASE_URL}architecture/courtyard-tree.webp`,
    alt: "Isolated Blender render of a courtyard tree and stone planter",
    description: "A planted tree in its stone surround, used four times in the courtyard."
  }
];
