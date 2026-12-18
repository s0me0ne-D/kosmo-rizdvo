import { makeRocketHero } from './Rocket.js';
import { makeSantaHero } from './Santa.js';
import { makeReindeerHero } from './Reindeer.js';

/** Playable heroes, in the order the picker shows them. */
export const HEROES = [
  { id: 'astronaut', name: 'Космонавт', about: 'Мчить на ракеті з реактивним полум’ям.', build: makeRocketHero },
  { id: 'santa', name: 'Санта', about: 'Летить у розписних санях із мішком подарунків.', build: makeSantaHero },
  { id: 'reindeer', name: 'Рудольф', about: 'Олень із червоним носом, що світить у темряві.', build: makeReindeerHero },
];

export const DEFAULT_HERO = HEROES[0].id;

export function heroById(id) {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}
