// Everything there is to choose from. The looks of papers, pens and inks live in style.css.
const list = (text) => text.split(' ');

export const OURS = {
  Love: list('heart two-hearts lips love-letter rose padlock key ring teddy bow speech-heart sparkles star'),
  Animals: list('cat dog bunny panda fox penguin owl duck bee butterfly whale'),
  'Food and drink': list('tea coffee cake croissant donut ice-cream strawberry cherries avocado pizza noodles fizz'),
  Outside: list('sun moon cloud rainbow flower tulip sunflower cactus umbrella wave'),
  'Far and near': list('plane train bus suitcase globe map-pin camera house'),
  Celebrations: list('balloon gift crown music diya lantern easter-egg pumpkin ghost'),
  Winter: list('snowflake snowman christmas-tree bauble pudding gingerbread hat'),
  Tape: ['rose', 'butter', 'sky', 'mint', 'kraft', 'night'].flatMap((colour) => ['stripes', 'dots', 'hearts', 'stars'].map((print) => `${colour}-${print}-tape`)),
};
export const STICKERS = Object.values(OURS).flat();
export const STAMPS = STICKERS.filter((name) => !name.endsWith('-tape'));

export const PAPERS = {
  lined: 'Lined', plain: 'Plain', squared: 'Squared', dotted: 'Dotted', notebook: 'Notebook', airmail: 'Airmail', gingham: 'Picnic', stripes: 'Stripes', candy: 'Candy', scallops: 'Scallops',
  hearts: 'Hearts', stars: 'Stars', blossom: 'Blossom', leaves: 'Leaves', clouds: 'Clouds', confetti: 'Confetti', bows: 'Bows', paws: 'Paws', cherries: 'Cherries', moons: 'Moons', snow: 'Snow', planes: 'Planes',
};
export const TINTS = {
  Cream: '#fffdf8', White: '#ffffff', Rose: '#f9d5da', Peach: '#fbdcc2', Butter: '#fbeab0', Mint: '#d3ecd8', Sky: '#d2e6f6', Lilac: '#e4dbf3', 'Brown paper': '#d9bb91', Coral: '#ef8d7a',
  Mustard: '#e0a93b', Sage: '#8fae8b', Teal: '#1f6f78', Forest: '#24503c', Berry: '#7d2242', Night: '#1f2747', Coal: '#2a2a2e',
};
export const PENS = { hand: 'Pen', neat: 'Neat', marker: 'Marker', bubble: 'Bubble', story: 'Storybook', loud: 'Loud', typed: 'Typed', plain: 'Plain' };
export const INKS = {
  Navy: '#1f2a44', Blue: '#2455b8', Sky: '#3f93cf', Teal: '#14727a', Green: '#2c7a43', Red: '#c0202f', Pink: '#d8437b', Orange: '#d2601a', Gold: '#b9862c', Brown: '#6b4022', Plum: '#6d2f63', Black: '#1c1c1e', White: '#ffffff',
};

export const PHRASES = [
  'I love you', 'Miss you', 'My favourite', 'Big hug', 'xoxo', 'You + me', 'Home soon', 'Always', 'Good morning', 'Sweet dreams', 'Sleep well', 'Made me smile',
  'So proud', 'You’ve got this', 'Thank you', 'Sorry', 'Look up!', 'Same moon', 'Counting days', 'Come here', 'Hello you', 'Yum', 'Ha ha', 'Best day', 'Wish you were here', 'Open me', 'Just because', 'Forever',
];
