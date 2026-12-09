// Shipyard's own Clips icon: a tall phone-shaped card with a play button and a second card peeking out behind it
// (the swipe feed). Original artwork, drawn in the same 24 px stroke style as the rest of the icon set.
import { createLucideIcon } from 'lucide-react-native';

export const ClipsIcon = createLucideIcon('ShipyardClips', [
  ['rect', { x: '8', y: '2.5', width: '12', height: '19', rx: '3', key: 'card' }],
  ['path', { d: 'M4.5 5.5v13', key: 'behind' }],
  ['path', { d: 'M12 9.2v5.6l4.4-2.8z', key: 'play' }],
]);
