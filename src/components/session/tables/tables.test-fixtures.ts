import { create } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

export const ANA = 'pc-ana';
export const BO = 'guard-bo';
export const DOV = 'guard-dov';
export const NAMES = new Map([
  [ANA, 'Ana'],
  [BO, 'Bo'],
  [DOV, 'Dov'],
]);

const LADYS_FAVOR = {
  id: 'ladys-favor',
  name: "Lady's Favor",
  dice: 5,
  sides: 6,
  keepAtLeast: 1,
  faceScores: [1, 2, 0, 4, 5, 6],
  lowWins: true,
  slots: [],
};
const SEATS = [
  { memberId: BO, guard: true, purseCopper: 300, sittingOut: false },
  { memberId: DOV, guard: true, purseCopper: 250, sittingOut: false },
  { memberId: ANA, guard: false, purseCopper: 0, sittingOut: false },
];

const BASE = {
  id: 'mess-hall-table',
  name: 'The mess hall table',
  game: LADYS_FAVOR,
  stakeCopper: 20,
  seats: SEATS,
  buttonMemberId: DOV,
  carryCopper: 0,
  handsPlayed: 2,
};

/** Between hands, Ana seated, Dov holds the button. */
export const BETWEEN_HANDS: GameTable = create(GameTableSchema, BASE);

/** Ana's turn: she kept a three and four dice are showing. */
export const ANA_ACTIVE: GameTable = create(GameTableSchema, {
  ...BASE,
  hand: {
    potCopper: 60,
    activeMemberId: ANA,
    seats: [
      {
        memberId: DOV,
        kept: [3, 3, 1, 2, 3],
        rolled: [],
        done: true,
        total: 3,
      },
      { memberId: ANA, kept: [3], rolled: [5, 1, 6, 2], done: false, total: 0 },
      { memberId: BO, kept: [], rolled: [], done: false, total: 0 },
    ],
  },
});

/** Bo's turn: Ana is done, Bo kept a one and four dice are showing. */
export const GUARD_ACTIVE: GameTable = create(GameTableSchema, {
  ...BASE,
  hand: {
    potCopper: 60,
    activeMemberId: BO,
    seats: [
      {
        memberId: DOV,
        kept: [3, 3, 1, 2, 3],
        rolled: [],
        done: true,
        total: 3,
      },
      {
        memberId: ANA,
        kept: [3, 1, 1, 2, 3],
        rolled: [],
        done: true,
        total: 4,
      },
      { memberId: BO, kept: [1], rolled: [4, 4, 2, 6], done: false, total: 1 },
    ],
  },
});
