export interface Bubble {
  id: number;
  row: number;
  col: number;
  color: string;
}

export const GRID_SIZE = 9;
export const COLORS = ['red', 'green', 'blue', 'yellow', 'purple', 'orange'];

function hasValidMove(grid: Bubble[]): boolean {
  for (const start of grid) {
    const visited = new Set<number>([start.id]);
    const queue = [start];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const b of grid) {
        if (visited.has(b.id) || b.color !== start.color) continue;
        if (Math.abs(b.row - curr.row) <= 1 && Math.abs(b.col - curr.col) <= 1) {
          visited.add(b.id);
          queue.push(b);
        }
      }
    }
    if (visited.size >= 3) return true;
  }
  return false;
}

function ensureValidMove(grid: Bubble[]): Bubble[] {
  if (hasValidMove(grid)) return grid;
  // Force a 3-match in the center by making 3 adjacent cells the same color
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  return grid.map(b => {
    if (b.row === 4 && (b.col === 3 || b.col === 4 || b.col === 5)) {
      return { ...b, color };
    }
    return b;
  });
}

let nextId = 0;
function createBubble(row: number, col: number): Bubble {
  return { id: nextId++, row, col, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
}

export function createGrid() {
  return ensureValidMove(Array.from({ length: GRID_SIZE ** 2 },
    (_, i) => createBubble(Math.floor(i / GRID_SIZE), i % GRID_SIZE)));
}

export function refill(grid: Bubble[], chain: Bubble[]) {
  const popped = new Set(chain.map(b => b.id));
  const next: Bubble[] = [];
  for (let col = 0; col < GRID_SIZE; col++) {
    const remaining = grid.filter(b => b.col === col && !popped.has(b.id))
      .sort((a, b) => b.row - a.row);
    for (let i = 0; i < GRID_SIZE; i++) {
      const row = GRID_SIZE - 1 - i;
      next.push(remaining[i] ? { ...remaining[i], row } : createBubble(row, col));
    }
  }
  return ensureValidMove(next);
}

export const TRASH_TALK = [
  'IS THAT ALL YOU GOT?',
  'MY GRANDMA POPS FASTER!',
  'GETTING SLEEPY?',
  'MY FISH CAN DO BETTER!',
  'YAWN... BORING!',
  'WAKE UP!!!',
  'YOU CALL THAT POPPING?',
  'NICE TRY THOUGH!',
];

export const EXCLAMATION_WORDS = [
  'AMAZING SPIDER KID!',
  'COWBOY CHICKEN!',
  'WOW YOU ARE GOOD!',
  'TURBO TIGER!',
  'PIRATES BOOTY!',
  'MEGA IRON KID!',
  'LIGHTNING BOY!',
  'NACHO NINJA!',
  'CRAZY COOL!',
  'SUSHI SOCKS!',
  'EPIC TACOS!',
  'STINKY PICKLE BALLS!',
  'SUPER STINKY!',
  'BANANA PANTS!',
  'SPICY BANANAS!',
  'BUBBLE BOSS!',
  'TURBO PANTS!',
  'TINY MUSTACHE!',
  'COSMIC WAFFLES!',
  'CAPTAIN NOODLES!',
  'ROCKET MONKEY!',
  'LASER TOES!',
  'TACO THUNDER!',
  'FLYING UNDERPANTS!',
  'PICKLE EXPLOSION!',
  'SNEAKY PANCAKES!',
  'MONSTER MUFFINS!',
];

export const EPIC_EXCLAMATION_WORDS = [
  'AMAZING!',
  'YOU ARE ON FIRE!',
  'INCREDIBLE!',
  'SUPER WIZARD KID!',
  'LEGENDARY!',
  'MAX POWER!',
  'EPIC!',
  'UNSTOPPABLE!',
  'OUTSTANDING!',
  'BUBBLE WIZARD!',
  'PHENOMENAL!',
  'I SEE YOU!',
];
