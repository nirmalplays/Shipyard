// Card frame geometry shared by every card frame: art hangs over the top of the profile card.
// View box 320 x 230; the card spans x 10..310 and its top edge is at y 70.
export const CARD_VB: [number, number] = [320, 230];
export const CARD_EDGE = { left: 10, right: 310, top: 70 };

/** Whole-card frames: the bottom piece's view box; the card's bottom edge sits at y WRAP_BOTTOM_EDGE (art may hang below). */
export const WRAP_BOTTOM_VB: [number, number] = [320, 160];
export const WRAP_BOTTOM_EDGE = 90;
/** Side rail tile, repeated down both card edges between the top and bottom pieces (card spans x 10..310). */
export const WRAP_SIDE_VB: [number, number] = [320, 80];
