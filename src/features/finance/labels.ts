export const expenseCategoryLabel = {
  electricity: "Listrik",
  dues: "Iuran",
  internet: "Internet",
  other: "Lain-lain",
} as const;

export type ExpenseCategoryKey = keyof typeof expenseCategoryLabel;
