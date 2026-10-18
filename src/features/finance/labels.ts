export const expenseCategoryLabel = {
  electricity: "Listrik",
  dues: "Iuran",
  internet: "Internet",
  other: "Lainnya",
} as const;

export type ExpenseCategoryKey = keyof typeof expenseCategoryLabel;
