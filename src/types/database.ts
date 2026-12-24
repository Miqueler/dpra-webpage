import type { Rank } from "@/lib/ranks";

export type CoinReason =
  | "signup_bonus"
  | "daily_bonus"
  | "invite_bonus"
  | "admin_grant"
  | "event_grant"
  | "roll_purchase"
  | "game_reward"
  | "streak_bonus"
  | "sticker_purchase"
  | "lootbox_purchase"
  | "hat_duplicate"
  | "lootbox_gift"
  | "stock_purchase"
  | "stock_sale"
  | "hat_purchase"
  | "hat_sale"
  | "hat_listing"
  | "practice_reward"
  | "roll_prize"
  | "roll_champion"
  | "proposal_reward";

/** A citizen's next online ATZAR roll, set by an admin (migration 0035). */
export type RiggedRoll = {
  id: string;
  user_id: string;
  roll_number: number;
  message: string;
  set_by: string | null;
  created_at: string;
  used_at: string | null;
};

/** The best ATZAR roll of a day or a week, and what it won (migration 0034). */
export type RollChampion = {
  period: "day" | "week";
  period_start: string;
  user_id: string | null;
  score: number | null;
  roll: number | null;
  prize: number;
  settled_at: string;
};

/** A hat on the market (migration 0031). */
export type HatListing = {
  id: string;
  seller: string;
  hat: string;
  /** Coins the buyer pays; negative when the seller pays the buyer. */
  price: number;
  created_at: string;
};

export type Profile = {
  id: string;
  username: string;
  avatar_url: string | null;
  rank: Rank;
  coins: number;
  /** Purchased ATZAR rolls not yet spent. Unlike the daily free roll, these never expire. */
  extra_rolls: number;
  is_admin: boolean;
  machine_code: string;
  invited_by: string | null;
  last_daily_bonus_at: string | null;
  /** Null until the citizen accepts the privacy policy. */
  privacy_accepted_at: string | null;
  created_at: string;
};

export type CoinTransaction = {
  id: string;
  user_id: string;
  amount: number;
  reason: CoinReason;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type DailyRoll = {
  id: string;
  user_id: string;
  roll_date: string;
  free_roll_used: boolean;
};

export type RngSession = {
  id: string;
  user_id: string;
  score: number | null;
  payload: Record<string, unknown> | null;
  source: string;
  played_at: string;
};

export type MachineSession = {
  id: string;
  code: string;
  user_id: string | null;
  created_at: string;
  expires_at: string;
  claimed_at: string | null;
  used_at: string | null;
};

export type AtzarSettings = {
  id: boolean;
  online_enabled: boolean;
  updated_at: string;
  updated_by: string | null;
};

export type AuthSettings = {
  id: boolean;
  email_login_enabled: boolean;
  updated_at: string;
  updated_by: string | null;
};

/** What a post in News is: an issue of the weekly bulletin, a website update or an announcement. */
export type NewsKind = "bulletin" | "update" | "announcement";

/** A post in News (the `bulletins` table keeps its first name). */
export type Bulletin = {
  id: string;
  kind: NewsKind;
  /** The Monday of the week the issue was posted in (YYYY-MM-DD). */
  week_of: string;
  title: string;
  body: string;
  author_id: string | null;
  author_username: string;
  created_at: string;
  updated_at: string;
};

export type BadgeProposalStatus = "pending" | "accepted" | "rejected";

/** A badge a citizen proposed for ATZAR, waiting for or after review. */
export type BadgeProposal = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: BadgeProposalStatus;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
};

export type ProposalStatus = "pending" | "accepted" | "rejected" | "implemented";
export type ProposalCategory = "game" | "feature" | "cosmetic" | "market" | "atzar" | "other";

/** Anything a citizen proposes for the site, apart from ATZAR badges (migration 0037). */
export type Proposal = {
  id: string;
  user_id: string;
  category: ProposalCategory;
  title: string;
  description: string;
  status: ProposalStatus;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  /** Coins paid for it once implemented. */
  reward: number | null;
  rewarded_by: string | null;
  rewarded_at: string | null;
};

export type BulletinEditor = {
  user_id: string;
  granted_by: string | null;
  granted_at: string;
};

export type StickerSpot = {
  id: string;
  user_id: string | null;
  author_username: string;
  /** Path of the photo inside the `sticker-photos` bucket. */
  photo_path: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  sticker_count: number;
  /** How many citizens like it. */
  like_count: number;
  created_at: string;
};

export type StickerLike = { spot_id: string; user_id: string; created_at: string };

export type StickerStorageUsage = {
  photos: number;
  bytes: number;
  unused_photos: number;
  unused_bytes: number;
};

export type GameSession = {
  user_id: string;
  game: "newspeak" | "interrogation" | "quota";
  day: string;
  locale: "ca" | "es" | "en";
  moves: unknown[];
  move_count: number;
  status: "playing" | "won" | "lost";
  score: number | null;
  started_at: string;
  finished_at: string | null;
};

export type ActivityDay = { user_id: string; day: string };

export type StreakMilestone = { days: number; coins: number };

export type BestRoll = {
  username: string;
  avatar_url: string | null;
  score: number;
  /** The number rolled, if the play reported one. */
  roll: number | null;
  played_at: string;
};

export type StickerRow = { id: string; price: number | null };

export type CitizenSticker = {
  user_id: string;
  sticker: string;
  source: "earned" | "shop" | "gift";
  acquired_at: string;
};

export type CitizenHat = {
  user_id: string;
  hat: string;
  copies: number;
  equipped: boolean;
  /** The finish it is worn with (migration 0032); null for plain. */
  finish: "shiny" | "golden" | "official" | null;
  acquired_at: string;
};

/** A finish a citizen has found for one of their hats (migration 0032). */
export type CitizenHatFinish = {
  user_id: string;
  hat: string;
  finish: "shiny" | "golden" | "official";
  acquired_at: string;
};

export type OpenedLootbox = {
  hat: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  duplicate: boolean;
  refund: number;
};

/** A crate opened with open_crate(): the hat, and its finish if it has one. */
export type OpenedCrate = OpenedLootbox & { finish: CitizenHatFinish["finish"] | null };

export type LootboxGift = {
  id: string;
  recipient: string;
  sender: string | null;
  from_admin: boolean;
  created_at: string;
  opened_at: string | null;
};

export type DailyGameResult = {
  user_id: string;
  username: string;
  avatar_url: string | null;
  status: "won" | "lost";
  score: number | null;
  finished_at: string;
};

export type Friendship = {
  id: string;
  user_id: string;
  friend_id: string;
  status: "pending" | "accepted";
  created_at: string;
};

export type LeaderboardRow = {
  user_id: string;
  username: string;
  avatar_url: string | null;
  rank: Rank;
  best_score: number | null;
  plays: number;
};

/** A part of the site the Commissariat can close (migration 0027). */
export type Feature =
  | "newspeak"
  | "interrogation"
  | "quota"
  | "shop"
  | "lootboxes"
  | "gifting"
  | "daily_bonus"
  | "market"
  | "hat_exchange"
  | "api";

export type FeatureSwitch = {
  feature: Feature;
  enabled: boolean;
  updated_at: string;
  updated_by: string | null;
};

/** The stock market (migration 0029). Prices come back from Postgres as strings. */
export type MarketCompany = {
  symbol: string;
  sector: string;
  price: number | string;
  fair_value: number | string;
  listing_price: number | string;
  volatility: number | string;
  depth: number;
  position: number;
};

export type MarketPrice = { symbol: string; recorded_at: string; price: number | string };

export type MarketEventKind = {
  id: string;
  scope: "company" | "market";
  sectors: string[] | null;
  weight: number;
  shock_min: number | string;
  shock_max: number | string;
  fair_min: number | string;
  fair_max: number | string;
  reference: string;
};

export type MarketNews = {
  id: number;
  kind: string;
  symbol: string | null;
  shock: number | string;
  fair: number | string;
  published_at: string;
};

export type MarketHolding = { user_id: string; symbol: string; shares: number; cost: number | string };

export type MarketTrade = {
  id: number;
  user_id: string;
  symbol: string;
  shares: number;
  coins: number;
  price: number | string;
  traded_at: string;
};

/** A citizen's key for the market API (migration 0036). Only its hash is kept. */
export type ApiKey = {
  id: string;
  user_id: string;
  name: string;
  prefix: string;
  key_hash: string;
  can_trade: boolean;
  created_at: string;
  last_used_at: string | null;
  window_start: string | null;
  window_requests: number;
};

export type MarketOverviewRow = {
  symbol: string;
  sector: string;
  price: number | string;
  liquidity: number | string;
  day_ago: number | string | null;
  week_ago: number | string | null;
  spark: (number | string)[];
};

export type MarketLeaderboardRow = {
  user_id: string;
  username: string;
  avatar_url: string | null;
  profit: number;
  holdings: number;
  trades: number;
};

export type BulkGiftAudience = "everyone" | "active" | "list";

/** A reward waiting behind a code, until it expires (migration 0042). */
export type EventCode = {
  code: string;
  reward_coins: number;
  reward_crates: number;
  reward_rolls: number;
  expires_at: string;
  created_by: string | null;
  created_at: string;
};

/** What admin_statistics() answers. */
export type AdminStatistics = {
  window_days: number;
  totals: {
    citizens: number;
    admins: number;
    new_citizens: number;
    coins: number;
    active_today: number;
    active_week: number;
    active_window: number;
    games: number;
    rolls: number;
    crates_opened: number;
    crates_waiting: number;
    gifts_sent: number;
    stickers_stuck: number;
    proposals_pending: number;
  };
  daily: {
    day: string;
    active: number;
    new_citizens: number;
    games: number;
    rolls: number;
    coins_in: number;
    coins_out: number;
  }[];
  coins_by_reason: { reason: CoinReason; created: number; destroyed: number; movements: number }[];
  games_by_kind: { game: string; won: number; lost: number; playing: number; players: number }[];
  hats_by_rarity: { rarity: string; kinds: number; owners: number; copies: number }[];
  most_active: { username: string; days: number }[];
  richest: { username: string; coins: number }[];
};

export type AdminCitizen = {
  id: string;
  username: string;
  avatar_url: string | null;
  rank: Rank;
  coins: number;
  is_admin: boolean;
  machine_code: string;
  created_at: string;
  last_daily_bonus_at: string | null;
  email: string | null;
  email_confirmed: boolean;
  last_sign_in_at: string | null;
  invited_by_username: string | null;
  invited_count: number;
  friend_count: number;
  plays: number;
  best_score: number | null;
  last_played_at: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; username: string; machine_code: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      coin_transactions: {
        Row: CoinTransaction;
        Insert: Partial<CoinTransaction> & { user_id: string; amount: number; reason: CoinReason };
        Update: Partial<CoinTransaction>;
        Relationships: [];
      };
      daily_rolls: {
        Row: DailyRoll;
        Insert: Partial<DailyRoll> & { user_id: string };
        Update: Partial<DailyRoll>;
        Relationships: [];
      };
      rng_sessions: {
        Row: RngSession;
        Insert: Partial<RngSession> & { user_id: string };
        Update: Partial<RngSession>;
        Relationships: [];
      };
      machine_sessions: {
        Row: MachineSession;
        Insert: Partial<MachineSession> & { code: string; expires_at: string };
        Update: Partial<MachineSession>;
        Relationships: [];
      };
      atzar_settings: {
        Row: AtzarSettings;
        Insert: Partial<AtzarSettings>;
        Update: Partial<AtzarSettings>;
        Relationships: [];
      };
      friendships: {
        Row: Friendship;
        Insert: Partial<Friendship> & { user_id: string; friend_id: string };
        Update: Partial<Friendship>;
        Relationships: [];
      };
      auth_settings: {
        Row: AuthSettings;
        Insert: Partial<AuthSettings>;
        Update: Partial<AuthSettings>;
        Relationships: [];
      };
      bulletins: {
        Row: Bulletin;
        Insert: Partial<Bulletin> & { title: string; body: string; author_username: string };
        Update: Partial<Bulletin>;
        Relationships: [];
      };
      badge_proposals: {
        Row: BadgeProposal;
        Insert: Partial<BadgeProposal> & Pick<BadgeProposal, "user_id" | "title" | "description">;
        Update: Partial<BadgeProposal>;
        Relationships: [];
      };
      proposals: {
        Row: Proposal;
        Insert: Partial<Proposal> & Pick<Proposal, "user_id" | "category" | "title" | "description">;
        Update: Partial<Proposal>;
        Relationships: [];
      };
      bulletin_editors: {
        Row: BulletinEditor;
        Insert: Partial<BulletinEditor> & { user_id: string };
        Update: Partial<BulletinEditor>;
        Relationships: [];
      };
      sticker_spots: {
        Row: StickerSpot;
        Insert: Partial<StickerSpot> & {
          author_username: string;
          photo_path: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<StickerSpot>;
        Relationships: [];
      };
      game_sessions: {
        Row: GameSession;
        Insert: Partial<GameSession> & Pick<GameSession, "user_id" | "game" | "day" | "locale">;
        Update: Partial<GameSession>;
        Relationships: [];
      };
      activity_days: {
        Row: ActivityDay;
        Insert: ActivityDay;
        Update: Partial<ActivityDay>;
        Relationships: [];
      };
      sticker_likes: {
        Row: StickerLike;
        Insert: Omit<StickerLike, "created_at">;
        Update: Partial<StickerLike>;
        Relationships: [];
      };
      feature_switches: {
        Row: FeatureSwitch;
        Insert: Pick<FeatureSwitch, "feature"> & Partial<FeatureSwitch>;
        Update: Partial<FeatureSwitch>;
        Relationships: [];
      };
      market_companies: {
        Row: MarketCompany;
        Insert: MarketCompany;
        Update: Partial<MarketCompany>;
        Relationships: [];
      };
      market_state: {
        Row: { id: boolean; last_tick: string };
        Insert: { id?: boolean; last_tick: string };
        Update: { last_tick?: string };
        Relationships: [];
      };
      market_prices: {
        Row: MarketPrice;
        Insert: MarketPrice;
        Update: Partial<MarketPrice>;
        Relationships: [];
      };
      market_event_kinds: {
        Row: MarketEventKind;
        Insert: MarketEventKind;
        Update: Partial<MarketEventKind>;
        Relationships: [];
      };
      market_news: {
        Row: MarketNews;
        Insert: Omit<MarketNews, "id">;
        Update: Partial<MarketNews>;
        Relationships: [];
      };
      market_holdings: {
        Row: MarketHolding;
        Insert: MarketHolding;
        Update: Partial<MarketHolding>;
        Relationships: [];
      };
      api_keys: {
        Row: ApiKey;
        Insert: Pick<ApiKey, "user_id" | "name" | "prefix" | "key_hash"> & Partial<ApiKey>;
        Update: Partial<ApiKey>;
        Relationships: [];
      };
      market_trades: {
        Row: MarketTrade;
        Insert: Omit<MarketTrade, "id" | "traded_at">;
        Update: Partial<MarketTrade>;
        Relationships: [];
      };
      lootbox_gifts: {
        Row: LootboxGift;
        Insert: Pick<LootboxGift, "recipient"> & Partial<LootboxGift>;
        Update: Partial<LootboxGift>;
        Relationships: [];
      };
      event_codes: {
        Row: EventCode;
        Insert: Pick<EventCode, "code" | "expires_at"> & Partial<EventCode>;
        Update: Partial<EventCode>;
        Relationships: [];
      };
      event_code_redemptions: {
        Row: { id: string; code: string; user_id: string; redeemed_at: string };
        Insert: { code: string; user_id: string };
        Update: never;
        Relationships: [];
      };
      hat_listings: {
        Row: HatListing;
        Insert: Pick<HatListing, "seller" | "hat" | "price"> & Partial<HatListing>;
        Update: Partial<HatListing>;
        Relationships: [];
      };
      rigged_rolls: {
        Row: RiggedRoll;
        Insert: Pick<RiggedRoll, "user_id" | "roll_number" | "message"> & Partial<RiggedRoll>;
        Update: Partial<RiggedRoll>;
        Relationships: [];
      };
      roll_champions: {
        Row: RollChampion;
        Insert: Pick<RollChampion, "period" | "period_start"> & Partial<RollChampion>;
        Update: Partial<RollChampion>;
        Relationships: [];
      };
      citizen_hat_finishes: {
        Row: CitizenHatFinish;
        Insert: Pick<CitizenHatFinish, "user_id" | "hat" | "finish">;
        Update: Partial<CitizenHatFinish>;
        Relationships: [];
      };
      citizen_hats: {
        Row: CitizenHat;
        Insert: Pick<CitizenHat, "user_id" | "hat"> & Partial<CitizenHat>;
        Update: Partial<CitizenHat>;
        Relationships: [];
      };
      stickers: {
        Row: StickerRow;
        Insert: StickerRow;
        Update: Partial<StickerRow>;
        Relationships: [];
      };
      citizen_stickers: {
        Row: CitizenSticker;
        Insert: Omit<CitizenSticker, "acquired_at"> & { acquired_at?: string };
        Update: Partial<CitizenSticker>;
        Relationships: [];
      };
      streak_milestones: {
        Row: StreakMilestone;
        Insert: StreakMilestone;
        Update: Partial<StreakMilestone>;
        Relationships: [];
      };
    };
    Views: {
      leaderboard: {
        Row: LeaderboardRow;
        Relationships: [];
      };
    };
    Functions: {
      grant_coins: {
        Args: {
          target_user: string;
          amount: number;
          grant_reason: "admin_grant" | "event_grant";
          grant_note?: string | null;
        };
        Returns: undefined;
      };
      set_rank: {
        Args: { target_user: string; new_rank: Rank };
        Returns: undefined;
      };
      delete_citizen: {
        Args: { target_user: string };
        Returns: undefined;
      };
      admin_citizens: {
        Args: Record<string, never>;
        Returns: AdminCitizen[];
      };
      create_machine_session: {
        Args: Record<string, never>;
        Returns: { code: string; expires_at: string }[];
      };
      claim_machine_session: {
        Args: { session_code: string };
        Returns: undefined;
      };
      set_online_machine: {
        Args: { enabled: boolean };
        Returns: undefined;
      };
      set_email_login: {
        Args: { enabled: boolean };
        Returns: undefined;
      };
      record_online_play: {
        Args: {
          target_user: string;
          play_score: number;
          play_payload: Record<string, unknown>;
        };
        Returns: "free" | "paid" | "disabled" | "no_rolls";
      };
      record_online_plays: {
        Args: {
          target_user: string;
          plays: { score: number; payload: Record<string, unknown> }[];
        };
        Returns: ("free" | "paid" | "disabled" | "no_rolls")[];
      };
      can_post_bulletin: {
        Args: { target_user: string };
        Returns: boolean;
      };
      review_proposal: {
        Args: { proposal_id: string; verdict: ProposalStatus };
        Returns: undefined;
      };
      reward_proposal: {
        Args: { proposal_id: string; coins: number };
        Returns: undefined;
      };
      review_badge_proposal: {
        Args: { proposal_id: string; verdict: BadgeProposalStatus };
        Returns: undefined;
      };
      set_bulletin_editor: {
        Args: { target_user: string; allowed: boolean };
        Returns: undefined;
      };
      post_bulletin: {
        Args: { bulletin_title: string; bulletin_body: string; bulletin_kind?: NewsKind };
        Returns: string;
      };
      update_bulletin: {
        Args: { bulletin_id: string; bulletin_title: string; bulletin_body: string; bulletin_kind?: NewsKind | null };
        Returns: undefined;
      };
      delete_bulletin: {
        Args: { bulletin_id: string };
        Returns: undefined;
      };
      post_sticker_spot: {
        Args: {
          photo: string;
          lat: number;
          lng: number;
          accuracy?: number | null;
          stickers?: number;
        };
        Returns: string;
      };
      delete_sticker_spot: {
        Args: { spot_id: string };
        Returns: string;
      };
      unused_sticker_photos: {
        Args: Record<string, never>;
        Returns: string[];
      };
      sticker_storage_usage: {
        Args: Record<string, never>;
        Returns: StickerStorageUsage[];
      };
      database_usage: {
        Args: Record<string, never>;
        Returns: number;
      };
      toggle_sticker_like: {
        Args: { spot: string };
        Returns: { liked: boolean; likes: number }[];
      };
      craft_hats: {
        Args: { hat_ids: string[] };
        Returns: { crafted_hat: string; crafted_rarity: string; upgraded: boolean }[];
      };
      list_hat: {
        Args: { hat_id: string; asking: number };
        Returns: string;
      };
      buy_hat: {
        Args: { listing_id: string };
        Returns: string;
      };
      withdraw_hat_listing: {
        Args: { listing_id: string };
        Returns: undefined;
      };
      open_crate: {
        Args: Record<string, never>;
        Returns: OpenedCrate[];
      };
      open_gift_crate: {
        Args: Record<string, never>;
        Returns: OpenedCrate[];
      };
      wear_hat: {
        Args: { hat_id: string | null; finish_id?: string | null };
        Returns: undefined;
      };
      open_lootbox: {
        Args: Record<string, never>;
        Returns: OpenedLootbox[];
      };
      open_gift_lootbox: {
        Args: Record<string, never>;
        Returns: OpenedLootbox[];
      };
      gift_lootbox: {
        Args: { recipient_username: string };
        Returns: string[];
      };
      admin_gift_lootboxes: {
        Args: { target_user: string; how_many: number };
        Returns: undefined;
      };
      admin_gift_rolls: {
        Args: { target_user: string; how_many: number };
        Returns: undefined;
      };
      admin_give_hat: {
        Args: { target_user: string; hat_id: string };
        Returns: undefined;
      };
      admin_give_sticker: {
        Args: { target_user: string; sticker_id: string };
        Returns: undefined;
      };
      market_advance: {
        Args: Record<string, never>;
        Returns: number;
      };
      market_buy: {
        Args: { company: string; shares: number };
        Returns: { bought: number; paid: number; price: number | string }[];
      };
      market_sell: {
        Args: { company: string; shares: number };
        Returns: { sold: number; received: number; price: number | string }[];
      };
      market_buy_for: {
        Args: { target_user: string; company: string; shares: number };
        Returns: { bought: number; paid: number; price: number | string }[];
      };
      market_sell_for: {
        Args: { target_user: string; company: string; shares: number };
        Returns: { sold: number; received: number; price: number | string }[];
      };
      create_api_key: {
        Args: { key_name: string; trading?: boolean };
        Returns: { id: string; token: string }[];
      };
      delete_api_key: {
        Args: { key_id: string };
        Returns: undefined;
      };
      api_key_use: {
        Args: { hash: string };
        Returns: { key_id: string; user_id: string; can_trade: boolean; rate_limited: boolean }[];
      };
      market_overview: {
        Args: Record<string, never>;
        Returns: MarketOverviewRow[];
      };
      market_history: {
        Args: { company: string; hours?: number };
        Returns: { recorded_at: string; price: number | string }[];
      };
      market_leaderboard: {
        Args: { how_many?: number };
        Returns: MarketLeaderboardRow[];
      };
      feature_enabled: {
        Args: { feature_name: Feature };
        Returns: boolean;
      };
      set_feature: {
        Args: { feature_name: Feature; enabled: boolean };
        Returns: undefined;
      };
      admin_bulk_gift: {
        Args: {
          audience: BulkGiftAudience;
          coins?: number;
          crates?: number;
          rolls?: number;
          active_days?: number;
          usernames?: string[] | null;
          gift_note?: string | null;
          dry_run?: boolean;
        };
        Returns: number;
      };
      admin_create_event_code: {
        Args: {
          code: string;
          reward_coins?: number;
          reward_crates?: number;
          reward_rolls?: number;
          expires_at: string;
        };
        Returns: undefined;
      };
      redeem_event_code: {
        Args: { code: string };
        Returns: { reward_coins: number; reward_crates: number; reward_rolls: number }[];
      };
      admin_statistics: {
        Args: { window_days?: number };
        Returns: AdminStatistics;
      };
      equip_hat: {
        Args: { hat_id: string | null };
        Returns: undefined;
      };
      remove_sticker: {
        Args: { target_user: string; sticker_id: string };
        Returns: undefined;
      };
      record_practice_win: {
        Args: { target_user: string; game_slug: string; puzzle_id: string };
        Returns: number;
      };
      admin_rig_roll: {
        Args: { target_user: string; roll_number: number; note: string };
        Returns: undefined;
      };
      admin_cancel_rigged_roll: {
        Args: { target_user: string };
        Returns: undefined;
      };
      take_rigged_roll: {
        Args: { target_user: string };
        Returns: { roll_number: number; message: string }[];
      };
      settle_roll_champions: {
        Args: Record<string, never>;
        Returns: number;
      };
      pay_roll_prize: {
        Args: { target_user: string; roll_tier: string };
        Returns: number;
      };
      award_stickers: {
        Args: { target_user: string; sticker_ids: string[] };
        Returns: string[];
      };
      buy_sticker: {
        Args: { sticker_id: string };
        Returns: number;
      };
      best_rolls: {
        Args: { period: "day" | "week" | "all"; max_rows?: number };
        Returns: BestRoll[];
      };
      daily_game_results: {
        Args: { game_slug: string; game_day: string; game_locale?: string | null };
        Returns: DailyGameResult[];
      };
      accept_privacy_policy: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      claim_daily_bonus: {
        Args: Record<string, never>;
        Returns: number;
      };
      redeem_invite: {
        Args: { inviter_username: string };
        Returns: undefined;
      };
      buy_roll: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      buy_rolls: {
        Args: { quantity: number };
        Returns: undefined;
      };
      spend_purchased_roll: {
        Args: { target_user: string };
        Returns: boolean;
      };
    };
  };
};
