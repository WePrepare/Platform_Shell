/**
 * System Design IRL, the episodes (M08's story track).
 *
 * Copied from plan_in_depth/Series_System_Design_IRL.md, the 47 episodes whose
 * sources have been read. 18 more wait on a source and are not listed: an
 * episode with no source is not announced. No imports, so it runs under `npm test`.
 *
 * What exists, as of 2026-12-09: S1E05 is a finished video (89 seconds), S1E01
 * has a script and a voiceover and no video, every other episode is planned.
 */

export interface Season {
  n: number;
  title: string;
}

export const SEASONS: Season[] = [
  { n: 1, title: "How the internet serves you" },
  { n: 2, title: "Your first scale-up" },
  { n: 3, title: "Handling real traffic" },
  { n: 4, title: "Scaling data" },
  { n: 5, title: "When things break" },
  { n: 6, title: "Distributed systems internals" },
  { n: 7, title: "Interview mastery" },
];

export type EpisodeStatus = "video" | "script" | "planned";

export interface Episode {
  /** "S1E05". */
  id: string;
  season: number;
  /** The question the episode opens with. */
  hook: string;
  /** The concept it teaches. */
  concept: string;
  /** The public source it is anchored in, with its date where the plan has one. */
  source: string;
  capstone: boolean;
  status: EpisodeStatus;
  /** Only a finished video has these. */
  video?: { src: string; poster: string };
}

// [id, hook, concept, source, capstone?]
const ROWS: [string, string, string, string, boolean?][] = [
  ["S1E01", "You tap Order. What actually happens?", "What system design is; the request journey", "Zomato, NYE 2023 scale post (29 Feb 2024)"],
  ["S1E02", "How does a name become a machine?", "DNS, TCP/UDP, HTTP/HTTPS", "Cloudflare, 1.1.1.1 launch post"],
  ["S1E03", "Why three ways to ask for the same data?", "API styles: REST, gRPC, GraphQL", "Facebook, GraphQL origin (14 Sep 2015)"],
  ["S1E05", "How many messages is a lot?", "Back-of-envelope estimation, latency numbers", "WhatsApp, Rick Reed talk (7 Mar 2014)"],
  ["S1E06", "What does 99.9% really cost you?", "Latency, throughput, availability (the nines)", "AWS S3 outage summary (2017)"],
  ["S1E07", "Can one database pair run a stock broker?", "The simple baseline: one master and one replica", "Zerodha, PostgreSQL post (Apr 2021)"],
  ["S1E08", "Draw version 0", "Redraw one company's v0 on the Canvas", "Reuse S1E07 (Zerodha)", true],
  ["S2E01", "A famous site runs on very few servers. How?", "Vertical vs horizontal scaling", "Stack Overflow, 2016 architecture post"],
  ["S2E02", "Who decides which server gets your request?", "Load balancing and its algorithms", "Facebook Katran (README) and Google Maglev (abstract)"],
  ["S2E05", "Rows or documents: how Discord chose", "SQL vs NoSQL", "Discord, billions of messages post"],
  ["S2E06", "The index that costs you consistency", "Indexing and transaction trade-offs", "Uber Schemaless (12 Jan 2016)"],
  ["S2E07", "Remembering the answer", "Caching basics: where, what, invalidation", "Facebook, “Scaling Memcache” (NSDI 2013)"],
  ["S2E08", "Bringing the video closer", "CDN", "Netflix Open Connect"],
  ["S2E09", "Scale the v0", "Take the Season 1 design past one machine", "Reuse S1E07 (Zerodha later sharded)", true],
  ["S3E01", "When the cache is full, what goes?", "Eviction policies and invalidation", "Twitter Twemcache README, with the Facebook paper"],
  ["S3E02", "Where do a billion files live?", "Blob/object storage", "Dropbox, Magic Pocket"],
  ["S3E03", "Don't make the customer wait for the kitchen", "Message queues, async work", "Zomato, Kafka as event-driven backbone (NYE 2023 post)"],
  ["S3E05", "How do you say slow down?", "Rate limiting (token bucket, concurrency limits)", "Stripe, rate limiters post"],
  ["S3E08", "From refreshing the page to live updates", "Polling, long-polling, WebSockets", "Slack, real-time messaging"],
  ["S3E09", "One database is a single point of failure", "Replication (leader and read replicas)", "GitHub, MySQL (Oct 2018 post)"],
  ["S4E01", "When one database isn't enough", "Sharding, logical vs physical, partition key", "Figma, databases post (14 Mar 2024)"],
  ["S4E02", "Add a server without moving everything", "Consistent hashing", "Amazon, Dynamo paper (SOSP 2007)"],
  ["S4E03", "Never lose an item in the cart", "Consistency models, CAP/PACELC", "Amazon, Dynamo paper"],
  ["S4E04", "How do you number a billion tweets?", "Unique ID generation", "Twitter Snowflake README"],
  ["S4E05", "Find the nearest driver in milliseconds", "Geospatial indexing", "Uber H3 (27 Jun 2018)"],
  ["S4E07", "When one key gets all the traffic", "Hot keys and hotspots", "Discord, trillions of messages post"],
  ["S4E08", "Counting without touching the disk", "Bloom filters", "Google Bigtable paper (OSDI 2006)"],
  ["S4E09", "Design the data first", "Data modelling around access patterns", "Discord (partition and clustering keys)"],
  ["S4E10", "Match riders and drivers", "Geospatial, sharding and consistency combined", "Uber (H3 and Schemaless)", true],
  ["S5E01", "43 seconds that became 24 hours", "SPOF, redundancy, failover", "GitHub, Oct 2018 incident"],
  ["S5E02", "Retrying makes it worse", "Timeouts, retries, backoff with jitter", "Amazon, AWS Architecture Blog and Builders' Library"],
  ["S5E03", "Stop calling the thing that's down", "Circuit breakers, bulkheads", "Netflix, Hystrix"],
  ["S5E04", "Charged twice?", "Idempotency", "Stripe, idempotency post"],
  ["S5E05", "When 25 million fans tap at once", "Traffic spikes, pre-scaling vs autoscaling, load testing", "Hotstar, World Cup 2019 (AWS re:Invent)"],
  ["S5E06", "Fail gracefully, not completely", "Graceful degradation, kill switches", "Hotstar (panic mode) and Zomato (degraded modes)"],
  ["S5E07", "The saga that Uber moved away from", "Sagas vs a consistent database", "Uber Fulfillment Platform on Spanner (29 Sep 2021)"],
  ["S5E09", "Break it on purpose", "Chaos engineering", "Netflix Chaos Monkey and Zomato NYE chaos tests"],
  ["S5E10", "One regex took down the internet", "Learning from a postmortem", "Cloudflare, July 2019"],
  ["S6E01", "Who's in charge?", "Consensus, leader election", "Raft paper, with GitHub's Orchestrator built on Raft"],
  ["S6E02", "Agreeing without a boss", "Quorums and gossip", "Amazon, Dynamo paper"],
  ["S6E03", "Two people edit at once", "Conflict resolution; CRDT-inspired design", "Figma, multiplayer (inspired by CRDTs, server-ordered)"],
  ["S6E04", "Why writes can be fast", "Storage engines: LSM trees, compaction", "Facebook, RocksDB (21 Nov 2013)"],
  ["S6E07", "Consistent across the planet", "Global strong consistency", "Google, Spanner paper (OSDI 2012)"],
  ["S7E01", "Forty-five minutes, five phases", "The framework and running the clock", "WhatsApp (worked example)"],
  ["S7E02", "Design a chat system", "Full walkthrough", "WhatsApp"],
  ["S7E03", "Design video streaming: the delivery side", "Walkthrough, scoped to delivery and CDN", "Netflix Open Connect"],
  ["S7E04", "Design ride-hailing", "Full walkthrough", "Uber (H3, Schemaless, Fulfillment)"],
];

const PILOT = { src: "/media/S1E05.mp4", poster: "/media/S1E05_poster.jpg" };

export const EPISODES: Episode[] = ROWS.map(([id, hook, concept, source, capstone]) => ({
  id,
  season: Number(id.slice(1, 2)),
  hook,
  concept,
  source,
  capstone: Boolean(capstone),
  status: id === "S1E05" ? "video" : id === "S1E01" ? "script" : "planned",
  ...(id === "S1E05" ? { video: PILOT } : {}),
}));

/**
 * The feed's order: what can be watched first, then the series as planned. A
 * feed that opens on a card saying "not made yet" has nothing to offer.
 */
export function feed(): Episode[] {
  const rank = (e: Episode) => (e.status === "video" ? 0 : 1);
  return [...EPISODES].sort((a, b) => rank(a) - rank(b) || EPISODES.indexOf(a) - EPISODES.indexOf(b));
}

export const STATUS_LABEL: Record<EpisodeStatus, string> = {
  video: "Watch now",
  script: "Script and voiceover done · video not made yet",
  planned: "Planned · not made yet",
};
