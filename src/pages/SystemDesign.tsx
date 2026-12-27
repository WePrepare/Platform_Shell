/**
 * `/system-design`: the System Design IRL series (M08's story track).
 *
 * One concept per episode, told through how a real company met a real problem.
 * Only what exists is shown as out: S1E05 (the pilot, rebuilt with the reel kit), plus drafts that staff
 * see until a person re-checks their source (S1E01, S1E02, S1E03, S1E06, S1E07, S1E08, S2E01, S2E02, S2E05, S2E06, S2E07, S2E08, S2E09, S3E01, S3E02, S3E03, S3E05, S3E08, S3E09, S4E01, S4E02, S4E03, S4E04, S4E05, S4E07, S4E08, S4E09, S4E10, S5E01, S5E02, S5E03, S5E04, S5E05, S5E06, S5E07, S5E09, S5E10, S6E01, S6E02, S6E03, S6E04, S6E07, S7E01, S7E02, S7E03, S7E04; made with the reel kit
 * in System_Design_Canvas `reels/`). Every season without an episode out
 * says "Coming soon". Counts come from
 * plan_in_depth/Series_System_Design_IRL.md (47 verified episodes planned,
 * 18 waiting on a source).
 *
 * The Practice tab is M08's canvas: pick a problem, draw the architecture, write
 * the reasoning, get graded. It is its own app and server (System_Design_Canvas,
 * port 8108), framed here the way `/gd` frames Group Discussion.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import { EmptyState, Icon, PageHeader, SkeletonRows, useSession } from "@ai/core";
import { useTheme } from "../lib/theme";

import { SDC_WEB } from "../lib/sdc";

/** `out` is how many episodes of the season can be watched today. */
const SEASONS: { n: number; title: string; topics: string; episodes: number }[] = [
  { n: 1, title: "How the internet serves you", topics: "Request journey, DNS, API styles, back-of-envelope estimation, the nines.", episodes: 7 },
  { n: 2, title: "Your first scale-up", topics: "Scaling out, load balancing, SQL vs NoSQL, caching, CDN.", episodes: 7 },
  { n: 3, title: "Handling real traffic", topics: "Eviction, blob storage, queues, rate limiting, real-time, replication.", episodes: 6 },
  { n: 4, title: "Scaling data", topics: "Sharding, consistent hashing, IDs, geospatial, hot keys, consistency.", episodes: 9 },
  { n: 5, title: "When things break", topics: "Failover, retries, circuit breakers, idempotency, chaos, postmortems.", episodes: 9 },
  { n: 6, title: "Distributed systems internals", topics: "Consensus, quorums, conflict resolution, LSM trees, global consistency.", episodes: 5 },
  { n: 7, title: "Interview mastery", topics: "The five-phase framework and full walkthroughs: chat, streaming, ride-hailing.", episodes: 4 },
];

const TOTAL = SEASONS.reduce((sum, s) => sum + s.episodes, 0);

type Video = { src: string; poster: string; blurb: string; seconds: number };
type Episode = { code: string; title: string; concept: string; video?: Video; draft?: boolean };

/**
 * The verified episodes of each season that has one out (plan_in_depth/Series_System_Design_IRL.md).
 * `draft` marks a finished video whose source a person has not yet re-checked.
 */
const SHELVES: { season: number; title: string; episodes: Episode[] }[] = [
  {
    season: 1,
    title: "How the internet serves you",
    episodes: [
      {
        code: "S1E01",
        title: "You tap Order. What actually happens?",
        concept: "The request journey",
        draft: true,
        video: {
          src: "/media/S1E01.mp4",
          poster: "/media/S1E01_poster.jpg",
          blurb:
            "The journey of one request, told through Zomato Engineering's post on New Year's Eve 2023 (29 Feb 2024). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 78 seconds.",
          seconds: 78,
        },
      },
      {
        code: "S1E05",
        title: "How many messages is a lot?",
        concept: "Back-of-envelope estimation",
        video: {
          src: "/media/S1E05.mp4",
          poster: "/media/S1E05_poster.jpg",
          blurb: "Back-of-envelope estimation, told through a public WhatsApp engineering talk (2014 figures, peaks included). Rebuilt with the reel kit. 84 seconds, one idea.",
          seconds: 84,
        },
      },
      {
        code: "S1E02",
        title: "How does a name become a machine?",
        concept: "DNS, TCP/UDP, HTTP",
        draft: true,
        video: {
          src: "/media/S1E02.mp4",
          poster: "/media/S1E02_poster.jpg",
          blurb:
            "DNS, told through Cloudflare's launch of its 1.1.1.1 resolver (1 Apr 2018). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 87 seconds.",
          seconds: 87,
        },
      },
      {
        code: "S1E03",
        title: "Why three ways to ask for the same data?",
        concept: "REST, gRPC, GraphQL",
        draft: true,
        video: {
          src: "/media/S1E03.mp4",
          poster: "/media/S1E03_poster.jpg",
          blurb:
            "API styles, told through Facebook's 2015 post on why it built GraphQL. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 81 seconds.",
          seconds: 81,
        },
      },
      {
        code: "S1E06",
        title: "What does 99.9% really cost you?",
        concept: "Latency, throughput, the nines",
        draft: true,
        video: {
          src: "/media/S1E06.mp4",
          poster: "/media/S1E06_poster.jpg",
          blurb:
            "Availability and the nines, told through AWS's summary of the S3 disruption of 28 Feb 2017. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S1E07",
        title: "Can one database pair run a stock broker?",
        concept: "One master, one replica",
        draft: true,
        video: {
          src: "/media/S1E07.mp4",
          poster: "/media/S1E07_poster.jpg",
          blurb:
            "One primary and one replica, told through Zerodha's post on running Console's databases on PostgreSQL (22 Apr 2021). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 83 seconds.",
          seconds: 83,
        },
      },
      {
        code: "S1E08",
        title: "Capstone: draw version 0",
        concept: "Redraw it on the canvas",
        draft: true,
        video: {
          src: "/media/S1E08.mp4",
          poster: "/media/S1E08_poster.jpg",
          blurb:
            "Season 1's capstone: estimate, then draw the smallest system that survives one machine dying, checked against Zerodha's real version 0 (2021 post). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
    ],
  },
  {
    season: 2,
    title: "Your first scale-up",
    episodes: [
      {
        code: "S2E01",
        title: "A famous site runs on very few servers. How?",
        concept: "Vertical vs horizontal scaling",
        draft: true,
        video: {
          src: "/media/S2E01.mp4",
          poster: "/media/S2E01_poster.jpg",
          blurb:
            "Vertical and horizontal scaling, told through Nick Craver's post \"Stack Overflow: The Architecture - 2016 Edition\" (17 Feb 2016). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 84 seconds.",
          seconds: 84,
        },
      },
      {
        code: "S2E02",
        title: "Who decides which server gets your request?",
        concept: "Load balancing",
        draft: true,
        video: {
          src: "/media/S2E02.mp4",
          poster: "/media/S2E02_poster.jpg",
          blurb:
            "Load balancing, told through Google's Maglev paper (NSDI 2016) and Meta's Katran. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 81 seconds.",
          seconds: 81,
        },
      },
      {
        code: "S2E05",
        title: "Rows or documents: how Discord chose",
        concept: "SQL vs NoSQL",
        draft: true,
        video: {
          src: "/media/S2E05.mp4",
          poster: "/media/S2E05_poster.jpg",
          blurb:
            "Choosing a database by its workload, told through Discord's post \"How Discord Stores Billions of Messages\" (Jan 2017). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S2E06",
        title: "The index that costs you consistency",
        concept: "Indexing and transactions",
        draft: true,
        video: {
          src: "/media/S2E06.mp4",
          poster: "/media/S2E06_poster.jpg",
          blurb:
            "Indexes across shards and eventual consistency, told through Uber Engineering's post on designing Schemaless (12 Jan 2016). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 83 seconds.",
          seconds: 83,
        },
      },
      {
        code: "S2E07",
        title: "Remembering the answer",
        concept: "Caching",
        draft: true,
        video: {
          src: "/media/S2E07.mp4",
          poster: "/media/S2E07_poster.jpg",
          blurb:
            "Look-aside caching and the thundering herd, told through Facebook's paper \"Scaling Memcache at Facebook\" (NSDI 2013). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 83 seconds.",
          seconds: 83,
        },
      },
      {
        code: "S2E08",
        title: "Bringing the video closer",
        concept: "CDN",
        draft: true,
        video: {
          src: "/media/S2E08.mp4",
          poster: "/media/S2E08_poster.jpg",
          blurb:
            "Content delivery networks, told through Netflix's Open Connect programme page. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 77 seconds.",
          seconds: 77,
        },
      },
      {
        code: "S2E09",
        title: "Capstone: scale the v0",
        concept: "Redraw it on the canvas",
        draft: true,
        video: {
          src: "/media/S2E09.mp4",
          poster: "/media/S2E09_poster.jpg",
          blurb:
            "Season 2's capstone: take version 0 past one machine, cheapest change first, checked against what Zerodha did (2021 post). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
    ],
  },
  {
    season: 3,
    title: "Handling real traffic",
    episodes: [
      {
        code: "S3E01",
        title: "When the cache is full, what goes?",
        concept: "Eviction policies and invalidation",
        draft: true,
        video: {
          src: "/media/S3E01.mp4",
          poster: "/media/S3E01_poster.jpg",
          blurb:
            "Cache eviction, told through Twitter's Twemcache README. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
      {
        code: "S3E02",
        title: "Where do a billion files live?",
        concept: "Blob and object storage",
        draft: true,
        video: {
          src: "/media/S3E02.mp4",
          poster: "/media/S3E02_poster.jpg",
          blurb:
            "Blob storage, told through Dropbox's post \"Inside the Magic Pocket\" (6 May 2016). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 82 seconds.",
          seconds: 82,
        },
      },
      {
        code: "S3E03",
        title: "Don't make the customer wait for the kitchen",
        concept: "Message queues, async work",
        draft: true,
        video: {
          src: "/media/S3E03.mp4",
          poster: "/media/S3E03_poster.jpg",
          blurb:
            "Message queues and async work, told through Zomato Engineering's post on New Year's Eve 2023 (29 Feb 2024). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 84 seconds.",
          seconds: 84,
        },
      },
      {
        code: "S3E05",
        title: "How do you say slow down?",
        concept: "Rate limiting",
        draft: true,
        video: {
          src: "/media/S3E05.mp4",
          poster: "/media/S3E05_poster.jpg",
          blurb:
            "Rate limiting and load shedding, told through Stripe's engineering blog post on scaling an API with rate limiters. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 87 seconds.",
          seconds: 87,
        },
      },
      {
        code: "S3E08",
        title: "From refreshing the page to live updates",
        concept: "Polling, long-polling, WebSockets",
        draft: true,
        video: {
          src: "/media/S3E08.mp4",
          poster: "/media/S3E08_poster.jpg",
          blurb:
            "Polling versus WebSockets, told through Slack Engineering's post \"Real-time Messaging\" (Apr 2023). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
      {
        code: "S3E09",
        title: "One database is a single point of failure",
        concept: "Replication",
        draft: true,
        video: {
          src: "/media/S3E09.mp4",
          poster: "/media/S3E09_poster.jpg",
          blurb:
            "Replication and replica lag, told through GitHub's post-incident analysis of 21 October 2018. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
    ],
  },
  {
    season: 4,
    title: "Scaling data",
    episodes: [
      {
        code: "S4E05",
        title: "How does Uber find the nearest driver?",
        concept: "Geospatial indexing",
        draft: true,
        video: {
          src: "/media/S4E05.mp4",
          poster: "/media/S4E05_poster.jpg",
          blurb:
            "Geospatial indexing with H3, told through Uber Engineering's H3 post (27 Jun 2018). Rebuilt with the reel kit. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S4E07",
        title: "When one key gets all the traffic",
        concept: "Hot keys and hot partitions",
        draft: true,
        video: {
          src: "/media/S4E07.mp4",
          poster: "/media/S4E07_poster.jpg",
          blurb:
            "Hot partitions and request coalescing, told through Discord's post \"How Discord Stores Trillions of Messages\" (Mar 2023). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S4E01",
        title: "When one database isn't enough",
        concept: "Sharding",
        draft: true,
        video: {
          src: "/media/S4E01.mp4",
          poster: "/media/S4E01_poster.jpg",
          blurb:
            "Horizontal sharding, told through Figma's post \"How Figma's Databases Team Lived to Tell the Scale\" (14 Mar 2024). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S4E02",
        title: "Add a server without moving everything",
        concept: "Consistent hashing",
        draft: true,
        video: {
          src: "/media/S4E02.mp4",
          poster: "/media/S4E02_poster.jpg",
          blurb:
            "Consistent hashing, told through Amazon's Dynamo paper (SOSP 2007). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 81 seconds.",
          seconds: 81,
        },
      },
      {
        code: "S4E03",
        title: "Never lose an item in the cart",
        concept: "Consistency models",
        draft: true,
        video: {
          src: "/media/S4E03.mp4",
          poster: "/media/S4E03_poster.jpg",
          blurb:
            "Consistency models and the CAP trade-off, told through Amazon's Dynamo paper (SOSP 2007). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S4E04",
        title: "How do you number a billion tweets?",
        concept: "Unique IDs",
        draft: true,
        video: {
          src: "/media/S4E04.mp4",
          poster: "/media/S4E04_poster.jpg",
          blurb:
            "Unique IDs without coordination, told through Twitter's Snowflake README (2010). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S4E08",
        title: "Knowing it's not there without touching the disk",
        concept: "Bloom filters",
        draft: true,
        video: {
          src: "/media/S4E08.mp4",
          poster: "/media/S4E08_poster.jpg",
          blurb:
            "Bloom filters, told through Google's Bigtable paper (OSDI 2006). Retitled from the draft: Bloom filters test membership, they don't count. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 84 seconds.",
          seconds: 84,
        },
      },
      {
        code: "S4E09",
        title: "Design the data first",
        concept: "Data modelling",
        draft: true,
        video: {
          src: "/media/S4E09.mp4",
          poster: "/media/S4E09_poster.jpg",
          blurb:
            "Data modelling around access patterns, told through Discord's posts on storing billions, then trillions, of messages (2017, 2023). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 84 seconds.",
          seconds: 84,
        },
      },
      {
        code: "S4E10",
        title: "Capstone: match riders and drivers",
        concept: "Redraw it on the canvas",
        draft: true,
        video: {
          src: "/media/S4E10.mp4",
          poster: "/media/S4E10_poster.jpg",
          blurb:
            "Season 4's capstone: design ride matching for one city, then compare with Uber's H3 and Schemaless posts. Practice figures are ours. Voiceover and captions. A draft: its sources have not been re-checked by a person yet. 90 seconds.",
          seconds: 90,
        },
      },
    ],
  },
  {
    season: 5,
    title: "When things break",
    episodes: [
      {
        code: "S5E01",
        title: "43 seconds that became 24 hours",
        concept: "Failover",
        draft: true,
        video: {
          src: "/media/S5E01.mp4",
          poster: "/media/S5E01_poster.jpg",
          blurb:
            "Failover and single points of failure, told through GitHub's post-incident analysis of 21 October 2018. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S5E02",
        title: "Retrying makes it worse",
        concept: "Retries, backoff with jitter",
        draft: true,
        video: {
          src: "/media/S5E02.mp4",
          poster: "/media/S5E02_poster.jpg",
          blurb:
            "Timeouts, retries and backoff with jitter, told through the AWS Architecture Blog's post on exponential backoff and jitter and the Amazon Builders' Library. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S5E03",
        title: "Stop calling the thing that's down",
        concept: "Circuit breakers",
        draft: true,
        video: {
          src: "/media/S5E03.mp4",
          poster: "/media/S5E03_poster.jpg",
          blurb:
            "Circuit breakers, bulkheads and fallbacks, told through the wiki of Netflix's Hystrix library on GitHub. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 87 seconds.",
          seconds: 87,
        },
      },
      {
        code: "S5E04",
        title: "Charged twice?",
        concept: "Idempotency",
        draft: true,
        video: {
          src: "/media/S5E04.mp4",
          poster: "/media/S5E04_poster.jpg",
          blurb:
            "Idempotency keys, told through Stripe's engineering blog post on designing robust and predictable APIs with idempotency. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
      {
        code: "S5E05",
        title: "When 25 million fans tap at once",
        concept: "Traffic spikes and pre-scaling",
        draft: true,
        video: {
          src: "/media/S5E05.mp4",
          poster: "/media/S5E05_poster.jpg",
          blurb:
            "Pre-scaling and game days, told through Hotstar's AWS re:Invent 2019 slides on 25 million concurrent viewers. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 82 seconds.",
          seconds: 82,
        },
      },
      {
        code: "S5E06",
        title: "Fail gracefully, not completely",
        concept: "Graceful degradation",
        draft: true,
        video: {
          src: "/media/S5E06.mp4",
          poster: "/media/S5E06_poster.jpg",
          blurb:
            "Graceful degradation and kill switches, told through Hotstar's AWS re:Invent 2019 slides and Zomato's engineering post on New Year's Eve 2023. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S5E07",
        title: "The saga that Uber moved away from",
        concept: "Sagas vs a consistent database",
        draft: true,
        video: {
          src: "/media/S5E07.mp4",
          poster: "/media/S5E07_poster.jpg",
          blurb:
            "Sagas against one strongly consistent database, told through Uber Engineering's 2021 post on rebuilding its Fulfillment Platform on Google Cloud Spanner. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S5E09",
        title: "Break it on purpose",
        concept: "Chaos engineering",
        draft: true,
        video: {
          src: "/media/S5E09.mp4",
          poster: "/media/S5E09_poster.jpg",
          blurb:
            "Chaos engineering, told through Netflix's Chaos Monkey README, the Principles of Chaos Engineering and Zomato's engineering post on New Year's Eve 2023. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S5E10",
        title: "One regex took down the internet",
        concept: "Learning from a postmortem",
        draft: true,
        video: {
          src: "/media/S5E10.mp4",
          poster: "/media/S5E10_poster.jpg",
          blurb:
            "Staged rollouts and blameless postmortems, told through Cloudflare's July 2019 post on the details of its outage on 2 July 2019. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
    ],
  },
  {
    season: 6,
    title: "Distributed systems internals",
    episodes: [
      {
        code: "S6E01",
        title: "Who's in charge?",
        concept: "Consensus, leader election",
        draft: true,
        video: {
          src: "/media/S6E01.mp4",
          poster: "/media/S6E01_poster.jpg",
          blurb:
            "Consensus and leader election, told through the Raft paper by Ongaro and Ousterhout and GitHub's analysis of its October 2018 incident, where Orchestrator runs on Raft. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 87 seconds.",
          seconds: 87,
        },
      },
      {
        code: "S6E02",
        title: "Agreeing without a boss",
        concept: "Quorums and gossip",
        draft: true,
        video: {
          src: "/media/S6E02.mp4",
          poster: "/media/S6E02_poster.jpg",
          blurb:
            "Quorums, hinted handoff and gossip, told through Amazon's 2007 Dynamo paper. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 82 seconds.",
          seconds: 82,
        },
      },
      {
        code: "S6E03",
        title: "Two people edit at once",
        concept: "Conflict resolution",
        draft: true,
        video: {
          src: "/media/S6E03.mp4",
          poster: "/media/S6E03_poster.jpg",
          blurb:
            "Conflict resolution with one server setting the order, told through Figma's 2019 engineering post on how its multiplayer technology works. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 86 seconds.",
          seconds: 86,
        },
      },
      {
        code: "S6E04",
        title: "Why writes can be fast",
        concept: "Storage engines: LSM trees, compaction",
        draft: true,
        video: {
          src: "/media/S6E04.mp4",
          poster: "/media/S6E04_poster.jpg",
          blurb:
            "LSM trees and compaction, told through Facebook's 2013 engineering post on building and open-sourcing RocksDB. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 90 seconds.",
          seconds: 90,
        },
      },
      {
        code: "S6E07",
        title: "Consistent across the planet",
        concept: "Global strong consistency",
        draft: true,
        video: {
          src: "/media/S6E07.mp4",
          poster: "/media/S6E07_poster.jpg",
          blurb:
            "External consistency, TrueTime and commit wait, told through Google's Spanner paper (OSDI 2012). Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
    ],
  },
  {
    season: 7,
    title: "Interview mastery",
    episodes: [
      {
        code: "S7E01",
        title: "Forty-five minutes, five phases",
        concept: "The framework and running the clock",
        draft: true,
        video: {
          src: "/media/S7E01.mp4",
          poster: "/media/S7E01_poster.jpg",
          blurb:
            "The five-phase interview framework, worked through on WhatsApp with figures from its 2014 talk on scaling. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S7E02",
        title: "Design a chat system",
        concept: "Full walkthrough",
        draft: true,
        video: {
          src: "/media/S7E02.mp4",
          poster: "/media/S7E02_poster.jpg",
          blurb:
            "A full chat-system walkthrough on the interview clock, checked against WhatsApp's 2014 talk on scaling. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 89 seconds.",
          seconds: 89,
        },
      },
      {
        code: "S7E03",
        title: "Design video streaming: the delivery side",
        concept: "Walkthrough, scoped to delivery and CDN",
        draft: true,
        video: {
          src: "/media/S7E03.mp4",
          poster: "/media/S7E03_poster.jpg",
          blurb:
            "A full walkthrough scoped to video delivery, with Netflix's Open Connect as the real-world anchor. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
      {
        code: "S7E04",
        title: "Design ride-hailing",
        concept: "Full walkthrough",
        draft: true,
        video: {
          src: "/media/S7E04.mp4",
          poster: "/media/S7E04_poster.jpg",
          blurb:
            "A full ride-hailing walkthrough on the interview clock, anchored in Uber's posts on H3, Schemaless and its Fulfillment Platform. Voiceover and captions. A draft: its source has not been re-checked by a person yet. 88 seconds.",
          seconds: 88,
        },
      },
    ],
  },
];

/**
 * The shelves a viewer sees. A draft (its source not yet re-checked by a person) is for staff to review, not
 * for students: Season 4 showed students a "Draft" tile (21 Dec live run, #89), where every other module keeps
 * a draft back until it is approved. A student sees a draft episode as one that isn't out yet: its tile stays,
 * without the video or the "Draft" mark. A season is on the shelf when it has an episode out for this viewer.
 */
function shelvesFor(staff: boolean) {
  const forViewer = (e: Episode): Episode => (staff || !e.draft ? e : { code: e.code, title: e.title, concept: e.concept });
  return SHELVES.map((sh) => ({ ...sh, episodes: sh.episodes.map(forViewer) })).filter((sh) => sh.episodes.some((e) => e.video));
}


/** A vertical player over the page, the way a short opens: big, centred, one thing to watch. */
function Viewer({ episode, onClose, onPractice }: { episode: Episode; onClose: () => void; onPractice: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  const v = episode.video!;
  // On <body>, not in the page: the page animates in with a transform, which would pin "fixed" to the page.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${episode.code}: ${episode.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      onClick={onClose}
    >
      <div className="flex max-h-full items-end gap-5" onClick={(e) => e.stopPropagation()}>
        <video
          controls
          autoPlay
          playsInline
          poster={v.poster}
          aria-label={`System Design IRL, ${episode.code}: ${episode.title}`}
          className="aspect-[9/16] h-[min(86dvh,56rem)] max-w-[92vw] rounded-2xl bg-black shadow-2xl"
        >
          <source src={v.src} type="video/mp4" />
        </video>
        <div className="hidden w-64 pb-2 text-white lg:block">
          {/* The code in the code face: in the text face a small "1" read as "I" ("SIE01"). */}
          <span className="text-xs text-white/60">
            <span className="font-mono">{episode.code}</span> · Season {Number(episode.code.slice(1, 2))}
            {episode.draft ? " · Draft" : ""}
          </span>
          <h2 className="mt-2 text-2xl font-light leading-tight tracking-[-0.01em]">{episode.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/70">{v.blurb}</p>
          <button
            type="button"
            onClick={onPractice}
            className="mt-5 inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-medium text-black hover:bg-white/90"
          >
            Practice on the canvas
          </button>
        </div>
      </div>
      <button
        ref={closeRef}
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
      >
        <Icon name="close" size={20} />
      </button>
    </div>,
    document.body,
  );
}

function Practice() {
  // The canvas is another origin: it gets the theme in its address at first, then by message, so a toggle does not reload it.
  const theme = useTheme();
  const [firstTheme] = useState(theme);
  const frame = useRef<HTMLIFrameElement>(null);
  const sendTheme = () => frame.current?.contentWindow?.postMessage({ type: "sdc:theme", theme }, new URL(SDC_WEB).origin);
  useEffect(() => {
    if (SDC_WEB) sendTheme();
  }, [theme]);
  // A cross-origin request without CORS still tells us whether anything answers on that port.
  const up = useQuery({
    queryKey: ["shell", "m08", "canvas"],
    enabled: Boolean(SDC_WEB),
    queryFn: () => fetch(SDC_WEB, { mode: "no-cors", signal: AbortSignal.timeout(6000) }).then(() => true),
    retry: false,
    staleTime: 10_000,
  });
  if (up.isLoading) return <SkeletonRows label="Opening the canvas" rows={2} className="mx-auto mt-10 max-w-xl" />;
  if (!SDC_WEB || up.isError) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <EmptyState icon="layers" title={SDC_WEB ? "The canvas isn't available right now" : "The canvas is not open here yet"}>
          <p>{SDC_WEB ? "Try again in a little while." : "We are working on bringing it to this site."} The series is still here.</p>
        </EmptyState>
      </div>
    );
  }
  return (
    <iframe
      title="System design canvas"
      ref={frame}
      src={`${SDC_WEB}${SDC_WEB.includes("?") ? "&" : "?"}theme=${firstTheme}`}
      onLoad={sendTheme}
      allow="clipboard-write"
      className="mt-4 block h-[calc(100dvh-13rem-var(--bug-bar))] min-h-[36rem] w-full rounded-xl border border-line bg-surface"
    />
  );
}

export function SystemDesign() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "practice" ? "practice" : "series";
  const [watching, setWatching] = useState<Episode | null>(null);
  const role = useSession()?.role;
  const staff = Boolean(role && role !== "student");
  const shelves = shelvesFor(staff);
  // Counted from what is shown, not typed in: the season list said "1 of 9 out" for a draft students cannot open.
  const outIn = (season: number) => shelves.find((sh) => sh.season === season)?.episodes.filter((e) => e.video).length ?? 0;
  const outTotal = shelves.reduce((n, sh) => n + sh.episodes.filter((e) => e.video).length, 0);
  const outCodes = shelves.flatMap((sh) => sh.episodes.filter((e) => e.video).map((e) => (e.draft ? `${e.code} (a draft until its source is re-checked)` : e.code)));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="System design"
        subtitle="Real companies, real problems. One concept per episode, from beginner to expert."
      />

      <div role="group" aria-label="System design" className="mt-4 inline-flex rounded-lg border border-line bg-surface-sunken p-0.5">
        {(["series", "practice"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setParams(t === "series" ? {} : { tab: t })}
            className="h-8 rounded-md px-4 text-sm text-ink-soft aria-pressed:bg-surface aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm"
          >
            {t === "series" ? "Series" : "Practice"}
          </button>
        ))}
      </div>

      {tab === "practice" ? (
        <Practice />
      ) : (
        <div className="mt-8 space-y-10">
          {shelves.map((shelf) => (
            <section key={shelf.season} aria-label={`Season ${shelf.season} episodes`}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold text-ink">Season {shelf.season} · {shelf.title}</h2>
                <span className="font-mono text-xs text-ink-faint">{shelf.episodes.filter((e) => e.video).length} of {shelf.episodes.length} out</span>
              </div>
              <ul className="-mx-1 mt-3 flex snap-x gap-3 overflow-x-auto px-1 pb-3">
                {shelf.episodes.map((e) => {
                  const out = Boolean(e.video);
                  const face = "relative block aspect-[9/16] w-[9.5rem] shrink-0 snap-start overflow-hidden rounded-xl border border-line text-left sm:w-44";
                  return (
                    <li key={e.code} className="shrink-0">
                      {out ? (
                        <button
                          type="button"
                          onClick={() => setWatching(e)}
                          aria-label={`Watch ${e.code}: ${e.title}`}
                          className={`${face} bg-black shadow-md transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand`}
                        >
                          <img src={e.video!.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
                          <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                          <span className="absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[0.625rem] text-white">{e.draft ? "Draft" : "New"}</span>
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-black shadow">
                              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M8 5v14l11-7z" fill="currentColor" />
                              </svg>
                            </span>
                          </span>
                        </button>
                      ) : (
                        <div className={`${face} flex flex-col justify-between bg-surface-sunken p-3`} aria-label={`${e.code}: ${e.title}, coming soon`}>
                          <span className="font-mono text-[0.625rem] text-ink-faint">{e.code}</span>
                          <span className="text-sm font-semibold leading-snug text-ink-soft">{e.concept}</span>
                          <span className="self-start rounded-full bg-surface px-2 py-0.5 text-[0.6875rem] font-medium text-ink-soft">Coming soon</span>
                        </div>
                      )}
                      {/* The title opens it too: only the poster did, and a click on the words did nothing (21 Dec
                          live run, #90). The poster stays the one button a keyboard reaches. */}
                      <div
                        className={`mt-2 w-[9.5rem] sm:w-44 ${out ? "cursor-pointer" : ""}`}
                        onClick={out ? () => setWatching(e) : undefined}
                      >
                        <div className={`line-clamp-2 text-[0.8125rem] font-medium leading-snug ${out ? "text-ink hover:text-brand" : "text-ink-soft"}`}>{e.title}</div>
                        <div className="mt-0.5 font-mono text-xs text-ink-faint">{out ? `${e.code} · ${e.video!.seconds} s` : e.code}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <section aria-label="Seasons">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-sm font-semibold text-ink">The series</h2>
              <span className="text-xs tabular-nums text-ink-faint">{TOTAL} episodes planned</span>
            </div>
            {/* Hairline rows, as on the website, not a grid of boxes. */}
            <ol className="mt-3 grid border-t border-line sm:grid-cols-2 sm:gap-x-10">
              {SEASONS.map((s) => (
                <li
                  key={s.n}
                  className="flex gap-4 border-b border-line py-4"
                >
                  <span className={`w-5 shrink-0 text-[0.9375rem] tabular-nums ${outIn(s.n) ? "text-brand" : "text-ink-faint"}`}>{s.n}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className={`text-[0.9375rem] font-medium ${outIn(s.n) ? "text-ink" : "text-ink-soft"}`}>{s.title}</div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          outIn(s.n) ? "bg-brand/10 text-brand" : "bg-surface-sunken text-ink-soft"
                        }`}
                      >
                        {outIn(s.n) ? `${outIn(s.n)} of ${s.episodes} out` : "Coming soon"}
                      </span>
                    </div>
                    <div className="mt-1 text-sm text-ink-soft">{s.topics}</div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {watching && (
            <Viewer
              episode={watching}
              onClose={() => setWatching(null)}
              onPractice={() => {
                setWatching(null);
                setParams({ tab: "practice" });
              }}
            />
          )}

          <p className="max-w-xl text-xs leading-relaxed text-ink-soft">
            Each episode is simplified, based on public sources only, and lists its sources and an as-of date. {outTotal}{" "}
            {outTotal === 1 ? "video is" : "videos are"} out so far: {outCodes.join(" and ")}. The rest are coming soon.
          </p>
        </div>
      )}
    </div>
  );
}
