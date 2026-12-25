/** Langkah yang pernah salah. Harus dijawab benar dua kali berturut-turut sebelum dianggap beres. */
export interface RepairItem {
  lineId: string;
  ply: number;
  left: number;
}

export type Repairs = Record<string, RepairItem>;

export const REPAIR_ROUNDS = 2;

export const repairKey = (lineId: string, ply: number) => `${lineId}#${ply}`;

export function addRepair(repairs: Repairs, lineId: string, ply: number): Repairs {
  return { ...repairs, [repairKey(lineId, ply)]: { lineId, ply, left: REPAIR_ROUNDS } };
}

export function answerRepair(repairs: Repairs, key: string, right: boolean): Repairs {
  const item = repairs[key];
  if (!item) return repairs;
  const left = right ? item.left - 1 : REPAIR_ROUNDS;
  if (left > 0) return { ...repairs, [key]: { ...item, left } };
  const { [key]: _done, ...rest } = repairs;
  return rest;
}
