export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'
export type Rank = 'A' | 'K' | 'Q' | 'J' | '10' | '9' | '8' | '7' | '6' | '5' | '4' | '3' | '2'

export interface CardValue {
  rank: Rank
  suit: Suit
}

export type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB'

export interface PlayerSeat {
  position: Position
  name: string
  stack: number
  status?: string
  isHero?: boolean
  isActive?: boolean
  isDealer?: boolean
  isWinner?: boolean
  cards?: CardValue[]
}

export type PokerAction = 'fold' | 'check' | 'call' | 'bet' | 'raise'

export interface AvailableAction {
  action: PokerAction
  label: string
  amount?: number
  min?: number
  max?: number
}

export interface ReferenceDecision {
  action: PokerAction
  amount?: number
  label: string
}

export type Street = 'Preflop' | 'Flop' | 'Turn' | 'River'

export interface HandSummary {
  heroStreet: number
  heroTotal: number
  aggressor: { position: Position; action: 'bet' | 'raise'; amount: number } | null
}

export interface StreetSnapshot {
  handSummary?: HandSummary
  street: Street
  pot: number
  board: CardValue[]
  seats: PlayerSeat[]
  actionHistory: string[]
}

export interface TrainingScenario {
  handSummary?: HandSummary
  id: string
  source: 'demo' | 'pokerbench' | 'solver' | 'simulation'
  street: Street
  handNumber: number
  totalHands?: number
  blinds: [number, number]
  pot: number
  board: CardValue[]
  seats: PlayerSeat[]
  actionHistory: string[]
  availableActions: AvailableAction[]
  prompt: string
  contextLabel: string
  effectiveStack: number
  preflopChartId?: string
  preflopChartUnavailable?: boolean
  revealed?: boolean
  referenceDecision?: ReferenceDecision
  streetSnapshots?: Partial<Record<Street, StreetSnapshot>>
  currentWager?: { position: Position; action: 'bet' | 'raise'; amount: number; isAllIn: boolean; toCall: number }
}

export interface Decision {
  action: PokerAction
  amount?: number
}
