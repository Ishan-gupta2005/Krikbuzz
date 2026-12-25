export interface Team {
  name: string;
  players: string[]; // 11, in batting order
  bowlers: string[]; // the 5 who bowl
}

// Teams and players are invented on purpose. A language model may know statistics about
// real cricketers and repeat them; it cannot know anything about these.
// Surnames are unique across both teams, so a surname alone identifies a player.
const MONSOONS = [
  'Ishaan Velankar', 'Kabir Sohoni', 'Devraj Thampuran', 'Nihal Barkakati', 'Rohan Chettiar',
  'Yuvaan Malhar', 'Tejas Nimbalkar', 'Omkar Phalke', 'Zubin Daruwala', 'Advait Kurup', 'Sarvesh Dongre',
];
const TUSKERS = [
  'Aarush Bhadoria', 'Viraj Singhania', 'Moksh Chundawat', 'Farhan Qureishi', 'Lakshay Tanwar',
  'Param Shekhawat', 'Jai Vaghela', 'Reyansh Bishnoi', 'Harjas Dhanoa', 'Dhruv Meghwal', 'Imran Kazi',
];

export const MALABAR: Team = {
  name: 'Malabar Monsoons',
  players: MONSOONS,
  bowlers: MONSOONS.slice(6),
};
export const THAR: Team = {
  name: 'Thar Tuskers',
  players: TUSKERS,
  bowlers: TUSKERS.slice(6),
};
