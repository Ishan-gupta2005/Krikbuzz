import { describe, expect, test } from 'vitest';
import { isBlocked } from '../../src/chat/blocklist.ts';
import { createRateLimiter } from '../../src/rateLimiter.ts';

describe('rate limiter', () => {
  test('allows 5 in 10 seconds, then says how long to wait', () => {
    let time = 0;
    const limiter = createRateLimiter(5, 10_000, () => time);
    for (time = 0; time < 5000; time += 1000) expect(limiter.hit('a')).toBe(0);
    expect(limiter.hit('a')).toBe(5); // the first attempt was at 0, and it is now 5000
    expect(limiter.hit('b')).toBe(0); // others are not affected
    time = 10_000;
    expect(limiter.hit('a')).toBe(0); // the first attempt has left the window
    expect(limiter.hit('a')).toBe(1); // the second one has not
  });
});

describe('blocklist', () => {
  test.each([
    'fuck you', 'FUUUCK', 'f u c k this', 'f.u.c.k', 'f*ck', 'sh1t', 'b!tch', 'a$$hole', 'tu chutiya hai', 'CHUTIYAAA',
    'bhenchod', 'madarch0d', 'चूतिया', 'I will kill you', 'kill yourself', 'go die', 'jaan se maar dunga',
    'you are an idiot', "you're such a loser", 'u r stupid',
  ])('blocks %j', (text) => expect(isBlocked(text)).toBe(true));

  test.each([
    'What a shot!', 'as good as it gets', 'class batting, great assist in the field', 'that was a stupid shot', 'he killed it',
    'kill the game now', '4 4 6 what an over', 'need 45 off 30', 'I am a fan', 'kya mast shot mara', 'Dhruv is on fire 🔥🔥',
    'a b c', 'maar chauka', 'WOOOW', 'have you seen that catch', 'you beauty', 'random question', 'brand new ball', '100* well played',
  ])('allows %j', (text) => expect(isBlocked(text)).toBe(false));
});
