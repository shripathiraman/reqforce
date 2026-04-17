// Predefined color palette for user avatars - creates consistent colors across sessions
const AVATAR_COLORS = [
  { bg: 'bg-cyan-500', text: 'text-white' },      // SC - Sarah Chen style
  { bg: 'bg-purple-500', text: 'text-white' },    // MJ - Marcus Johnson style
  { bg: 'bg-pink-500', text: 'text-white' },      // PP - Priya Patel style
  { bg: 'bg-lime-500', text: 'text-white' },      // JW - James Wilson style
  { bg: 'bg-blue-500', text: 'text-white' },      // AM - Aisha Mohammed style
  { bg: 'bg-emerald-500', text: 'text-white' },   // DK - David Kim style
  { bg: 'bg-amber-500', text: 'text-white' },
  { bg: 'bg-rose-500', text: 'text-white' },
  { bg: 'bg-indigo-500', text: 'text-white' },
  { bg: 'bg-teal-500', text: 'text-white' },
];

/**
 * Get a consistent color for a user based on their email or ID
 * Uses a simple hash to ensure the same user always gets the same color
 */
export function getAvatarColor(identifier: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = ((hash << 5) - hash) + identifier.charCodeAt(i);
    hash = hash & hash; // Convert to 32-bit integer
  }
  
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
}
