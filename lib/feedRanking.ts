export type RankablePost = {
  id: string;
  user_id: string | null;
  sport?: string | null;
  likes_count: number;
  liked_by: string[];
  comments: unknown[];
  created_at: string;
};

export type FeedViewer = {
  id: string;
  followingIds: ReadonlySet<string>;
  sports: string[];
};

const FOLLOWING = 3;
const PLAYS_SPORT = 1.5;
const LIKED_SPORT = 1;
const LIKED_AUTHOR = 1;
const ENGAGEMENT = 0.5;
/** Posts the viewer already liked have been seen, so new ones go first. */
const ALREADY_LIKED = 0.6;
/** Each further post by the same author counts for less, so nobody fills the feed. */
const REPEAT_AUTHOR = 0.7;

const normalize = (sport?: string | null) => (sport || '').trim().toLowerCase();

/**
 * Orders posts for one viewer. A post earns points for who wrote it, its sport
 * and its likes and comments, and those points fade as the post gets older.
 */
export function rankPosts<T extends RankablePost>(
  posts: T[],
  viewer: FeedViewer,
  now = Date.now()
): T[] {
  const liked = posts.filter((p) => p.liked_by.includes(viewer.id));
  const likedAuthors = new Set(liked.map((p) => p.user_id));
  const likedSports = new Set(liked.map((p) => normalize(p.sport)));
  const playedSports = new Set(viewer.sports.map(normalize));

  const scored = posts.map((post) => {
    const sport = normalize(post.sport);
    const isLiked = post.liked_by.includes(viewer.id);
    let points = 1;
    if (post.user_id && post.user_id !== viewer.id) {
      if (viewer.followingIds.has(post.user_id)) points += FOLLOWING;
      if (likedAuthors.has(post.user_id)) points += LIKED_AUTHOR;
    }
    if (sport && playedSports.has(sport)) points += PLAYS_SPORT;
    if (sport && likedSports.has(sport)) points += LIKED_SPORT;
    points += ENGAGEMENT * Math.log2(1 + post.likes_count + 2 * post.comments.length);
    if (isLiked) points *= ALREADY_LIKED;

    const ageHours = Math.max(0, now - Date.parse(post.created_at)) / 3_600_000;
    return { post, score: points / Math.pow(ageHours + 12, 0.8) };
  });

  const ranked: T[] = [];
  const shownByAuthor = new Map<string, number>();
  const currentScore = ({ post, score }: (typeof scored)[number]) =>
    score * Math.pow(REPEAT_AUTHOR, shownByAuthor.get(post.user_id ?? post.id) ?? 0);

  while (scored.length > 0) {
    let best = 0;
    for (let i = 1; i < scored.length; i++) {
      if (currentScore(scored[i]) > currentScore(scored[best])) best = i;
    }
    const [{ post }] = scored.splice(best, 1);
    const author = post.user_id ?? post.id;
    shownByAuthor.set(author, (shownByAuthor.get(author) ?? 0) + 1);
    ranked.push(post);
  }
  return ranked;
}
