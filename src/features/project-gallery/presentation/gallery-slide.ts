export type GallerySlide = {
  id: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  /** In a uniform frame, `contain` shows the whole capture instead of its top crop. */
  fit?: "contain";
};
