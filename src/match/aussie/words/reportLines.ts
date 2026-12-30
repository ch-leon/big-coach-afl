// src/match/aussie/words/reportLines.ts — the local paper's lines, in the voice of docs/hub/tone.md: a
// country paper that knows everybody in it. A line may only say what its list is for and what its blanks
// hold, so everything under `wasteful` is true of any wasteful loss, and nothing under a swap says the
// swap did it: only what happened after. Club names are plural and take no "the".
import type { Extra, Magnet, Shape, Story, Swing } from './reportFacts';

type Lines<K extends string> = Readonly<Record<K, readonly string[]>>;

/** What the match was. */
export const HEADLINES: Lines<Story> = {
  draw: ['Nobody wins, nobody buys', 'All square, all confused', 'Points shared, chips not', '{home} and {away} call it even', 'Everybody shakes hands, nobody smiles'],
  last: ['{winners} win it in the last minute', '{winners} leave it late', '{losers} pipped at the post', 'Last minute, last laugh', '{losers} so close, so cranky'],
  comeback: ['{winners} back from the dead', '{losers} let one get away', 'Never leave early', '{winners} get up off the grass', 'Down {down}, still won'],
  hiding: ['{winners} by plenty', '{losers} would rather not say', 'Avert your eyes, {losers}', '{winners} hand out a hiding', 'Long day out for {losers}'],
  wasteful: ['{losers} kick themselves', 'Wrong gap, {losers}', '{losers} miss their way to a loss', 'Straight kicking wins it for {winners}', '{winners} need fewer goes at it', '{losers} had the shots, not the score'],
  close: ['{winners} by a whisker', '{winners} hang on', 'Count it again, {losers}', '{losers} just miss', 'Fingernails off the menu'],
  shootout: ['Goals for everybody, win for {winners}', 'Somebody oil the scoreboard', '{winners} win a shootout', 'Backmen take the day off', 'Horns worn out in {winners} win', '{losers} kick plenty, cop more'],
  slog: ['{winners} win a slog', 'Goals hard to come by', '{winners} win ugly, will take it', 'Not pretty, still counts', '{losers} lose the arm wrestle'],
  steady: ['{winners} get the job done', '{winners} too good for {losers}', '{winners} see off {losers}', 'Tidy work, {winners}', '{losers} come up short'],
};

/** What happened. */
export const OPENERS: Lines<Story> = {
  draw: [
    '{home} and {away} finished level, {score}, and nobody knew whether to clap.',
    'It ended {score}. Both clubs sang their song, badly.',
    '{home} and {away} could not be split, {score}. They will argue it out at the canteen.',
    'All that running for {score}. {home} and {away} share the points and the sore legs.',
  ],
  last: [
    '{winners} went in front in the last minute and beat {losers} {score}.',
    '{losers} needed one more stop and did not get it. {winners} won it at the death, {score}.',
    '{winners} beat {losers} {score}, and left it later than anybody should.',
    'With a minute to go {winners} were not in front. At the siren they were, {score}.',
  ],
  comeback: [
    '{winners} were {down} behind, and beat {losers} {score}.',
    '{losers} led by {down} and still found a way to lose, {score}.',
    'Anybody who left with {winners} {down} down missed the good part. They won it {score}.',
    'At {down} up, {losers} had one hand on it. {winners} took it off them, {score}.',
  ],
  hiding: [
    '{winners} beat {losers} by {margin}, {score}, and it felt like more.',
    '{winners} won by {margin}, {score}. {losers} will be running laps on Tuesday.',
    'It finished {score}. {losers} have asked if anybody taped it, and hope not.',
    '{winners} had {margin} to spare over {losers}, {score}, and gave none of it back.',
  ],
  wasteful: [
    '{losers} had {theirs} scoring shots to {ours} and lost, {score}. {winners} just kicked straighter.',
    '{winners} beat {losers} {score} with fewer shots on the board: {ours} to {theirs}.',
    'More shots, fewer points. {losers} went down to {winners} {score}, and it is on their boots.',
    '{losers} did the work and {winners} kicked the goals, {score}.',
  ],
  close: [
    '{winners} beat {losers} by {margin}, {score}, and the car horns are still going.',
    'It was {margin} in it at the siren. {winners} had them, {score}, and {losers} did not.',
    '{winners} got home by {margin} against {losers}, {score}.',
    '{losers} were one kick away from {winners} at the siren. It finished {score}.',
  ],
  shootout: [
    '{winners} beat {losers} {score} on a day when the goals were wide and the backmen were wider.',
    'There were {goals} goals in it, and {winners} kicked the right ones: {score} over {losers}.',
    '{winners} outscored {losers} {score}, and both goal umpires have sore arms.',
    'Nobody could stop anybody. {winners} beat {losers} {score}.',
  ],
  slog: [
    '{winners} beat {losers} {score} in a match nobody will frame.',
    'Goals were as rare as a cold pie. {winners} beat {losers} {score}.',
    '{winners} got the better of {losers} {score}, mostly by being less untidy.',
    'It took a while and it was no oil painting, but {winners} beat {losers} {score}.',
  ],
  steady: [
    '{winners} beat {losers} by {margin}, {score}, without spilling their tea.',
    '{winners} were {margin} too good for {losers}, {score}.',
    '{losers} hung about, but {winners} had the answers, {score}.',
    'It finished {score}. {winners} had {margin} on {losers} and looked like it.',
  ],
};

/** The swing of the game: how it got to that score. */
export const SWINGS: Lines<Swing> = {
  run: [
    '{team} kicked {n} goals in a row {between}, and that was the shape of it.',
    'The swing came {between}, when {team} kicked {n} on the trot.',
    '{n} goals running to {team}, all {between}, did most of the talking.',
    'Take out the {n} straight goals {team} kicked {between} and it is a different paper.',
  ],
  seesaw: [
    'The lead changed hands {n} times, which is hard on the scoreboard kid.',
    'It went back and forth, with {n} changes of lead before it settled.',
    'Nobody held it for long. The lead changed {n} times.',
    'There were {n} lead changes, and somebody was cranky after each one.',
  ],
  wire: [
    '{winners} got in front {when} and were never caught.',
    '{player} opened the scoring {when}, and {winners} led from there.',
    '{winners} scored first, {when}, and {losers} chased all day.',
    'Once {player} put {winners} on the board {when}, they stayed in front.',
  ],
  front: [
    '{player} put {winners} in front for good {when}.',
    'The one that counted came {when}, when {player} gave {winners} the lead they kept.',
    '{winners} hit the front {when}, and stayed there.',
    '{winners} took the lead {when}, and nobody got it off them.',
    'It turned {when}. {player} scored, {winners} led, and that was that.',
  ],
  level: [
    '{player} got {team} level {when}, and nobody could find another score.',
    'The last score of the day was {player} tying it up {when}.',
    '{team} drew level through {player} {when}, and there it stayed.',
    'It was {player} who squared it for {team}, {when}.',
    '{team} squared it {when}, and nobody could find another score.',
  ],
};

/** Best on ground, by what he was best at. */
export const MEN: Lines<Shape> = {
  goals: [
    '{player} kicked {n} for {team} and will bring it up at training.',
    '{player} was the pick of them, with {n} goals for {team}.',
    'Best for {team} was {player}. {n} goals, and he wanted more.',
    '{team} kept looking for {player}, and he kept kicking them. {n} in all.',
  ],
  cuts: [
    '{player} cut off {n} for {team}, as if he had been sent the plan.',
    '{player} was best for {team}, with {n} intercept marks and a grin.',
    'Anything kicked near {player} stayed there. {n} intercept marks for {team}.',
    '{n} times {player} marked a ball meant for somebody else. {team} did not send it back.',
  ],
  spoils: [
    '{player} spoiled {n} for {team} and should have that fist insured.',
    '{player} was a pest all day for {team}, with {n} spoils.',
    '{n} spoils from {player}. {team} will take one of him every week.',
    'Best for {team} was {player}, who punched {n} away and enjoyed each one.',
  ],
  marks: [
    '{player} took {n} marks for {team}, and the hands never looked in doubt.',
    'Best for {team} was {player}, with {n} marks.',
    '{n} marks to {player}, who was the best of {team}.',
    'If it was in the air, {player} was under it. {n} marks for {team}.',
  ],
  tackles: [
    '{player} laid {n} tackles for {team}. Several people are still sore.',
    'Best for {team} was {player}, with {n} tackles and no manners.',
    '{n} tackles from {player} did a lot of the hard yards for {team}.',
    '{player} hung on to everybody he met. {n} tackles for {team}.',
  ],
  taps: [
    '{player} won {n} taps and had the middle to himself for {team}.',
    'Best for {team} was {player} in the ruck, with {n} taps.',
    '{n} taps to {player}. {team} got first look because of it.',
    '{player} got a hand to {n} of them in the ruck for {team}. His knees sent a bill.',
  ],
  ball: [
    '{player} had it {n} times for {team} and never looked tired of it.',
    'Best for {team} was {player}, who had {n} touches.',
    '{n} touches for {player}. {team} just kept finding him.',
    'The ball followed {player} about like a kelpie. {n} touches for {team}.',
  ],
  allround: [
    '{player} was best for {team}, with {done}.',
    'Best for {team} was {player}, who did a bit of everything: {done}.',
    '{team} had plenty of workers and {player} was the best of them, with {done}.',
    '{player} got through the work for {team}. Put him down for {done}.',
  ],
};

/** The other side's best man gets a line too. */
export const RIVALS: readonly string[] = [
  'For {team}, {player} was the pick, with {done}.',
  '{player} did his bit for {team}: {done}.',
  '{team} had {player} to thank for plenty. He finished with {done}.',
  'Nobody can blame {player}, who had {done} for {team}.',
];

/** Something else about it. */
export const EXTRAS: Lines<Extra> = {
  grab: [
    'Grab of the day was {player} over {on}. The ladder has been returned.',
    '{player} sat on {on} to take the mark of the day. {on} is considering rent.',
    'The mark they will talk about was {player}, up on {on}.',
    '{on} was under it when {player} took the grab of the day. Sorry, {on}.',
  ],
  sprayed: [
    '{team} finished with {line}. There are cones in the shed, and they will be used.',
    '{team} kicked {line}, and the goal umpire got to know the small gap.',
    'At {line}, {team} need a longer look at the big sticks.',
    '{line} says {team} found everything but the middle.',
  ],
  drops: [
    '{n} marks hit the grass between the two of them. Butter has been ruled out.',
    'The two sides dropped {n} marks. Nobody wants to talk about it.',
    'There were {n} dropped marks. The gloves suggestion has been noted.',
    'Hands were ordinary all round, with {n} marks put down.',
  ],
  full: [
    '{n} went out on the full, and one windscreen is having a think.',
    'The fence wore it, with {n} out on the full.',
    'Whoever fetched the {n} kicks that went out on the full is owed a snag.',
    '{n} kicks went over the line on the full. The kelpie brought most of them back.',
  ],
};

/** Each end of a swap, with what the men in it did afterwards. */
export const MAGNETS: Lines<Magnet> = {
  'up:goals': [
    '{player} went forward {when} and finished with {done} up there.',
    '{player} was sent forward {when}. From then on he had {done}.',
    'Forward went {player} {when}, and {done} came after it.',
    'The coach sent {player} forward {when}. He had {done} from there.',
  ],
  'up:marks': [
    '{player} went forward {when} and had {done}, but no goal.',
    '{player} was sent forward {when}. He got {done} up there without a goal.',
    'Forward went {player} {when}, for {done} and no goal.',
  ],
  'up:quiet': [
    '{player} went forward {when} and did not get a mark or a goal there.',
    '{player} was sent forward {when} and hardly bothered the scoreboard kid. No marks, no goals.',
    'Forward went {player} {when}, and the ball went somewhere else. No marks, no goals.',
  ],
  'down:goals': [
    'Down back, {foe} had {lost} on {on}.',
    'Down back, that left {on} with {foe}, who had {lost}.',
    'Down back, {on} got {foe}, and {foe} got {lost}.',
  ],
  'down:marks': [
    'Down back, {foe} got {lost} on {on}, but no goal.',
    'Down back, {on} gave {foe} {lost} and not a goal.',
    'Down back, that left {on} with {foe}, who had {lost} but no goal.',
  ],
  'down:clean': [
    'Down back, {on} kept {foe} without a mark or a goal.',
    'Down back, {foe} did not get a mark or a goal on {on}.',
    'Down back, that left {on} with {foe}, who did not get a mark or a goal.',
  ],
  start: ['{player} started forward and finished with {done}.', '{player} was sent forward for the first bounce and had {done}.'],
  'start:quiet': ['{player} started forward and did not get a mark or a goal there.', '{player} was sent forward for the first bounce. No marks, no goals.'],
  other: ['{player} and {on} changed places {when}.', '{player} went to {spot} {when}, and {on} took his spot.'],
  home: ['Then the magnets went back.', 'After that they both went home to their own spots.'],
  more: ['{team} moved their magnets {n} times in all.', 'It was {n} swaps in all for {team}.'],
  theirs: ['{team} had a go at it too.', '{team} moved a magnet of their own.'],
  none: ['No magnets moved for {team}. The board finished as it started.', '{team} left the magnets where they were.', 'The {team} board was not touched all day.'],
};
