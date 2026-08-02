export type RankedItem<T> = {
  id: string;
  item: T;
  vectorScore: number;
  keywordScore: number;
};

export type FusedItem<T> = RankedItem<T> & {
  fusedScore: number;
  vectorRank: number;
  keywordRank: number;
};

/** Reciprocal Rank Fusion over vector + keyword rankings. */
export function reciprocalRankFusion<T>(
  items: Array<RankedItem<T>>,
  k = 60,
): Array<FusedItem<T>> {
  const byVector = [...items].sort((a, b) => b.vectorScore - a.vectorScore);
  const byKeyword = [...items].sort((a, b) => b.keywordScore - a.keywordScore);

  const vectorRank = new Map<string, number>();
  const keywordRank = new Map<string, number>();
  byVector.forEach((item, idx) => vectorRank.set(item.id, idx + 1));
  byKeyword.forEach((item, idx) => keywordRank.set(item.id, idx + 1));

  return items
    .map((item) => {
      const vr = vectorRank.get(item.id) ?? items.length;
      const kr = keywordRank.get(item.id) ?? items.length;
      const fusedScore = 1 / (k + vr) + 1 / (k + kr);
      return {
        ...item,
        fusedScore,
        vectorRank: vr,
        keywordRank: kr,
      };
    })
    .sort((a, b) => b.fusedScore - a.fusedScore);
}
