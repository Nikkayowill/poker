import type { Metadata } from "next";
import { AnteUpSudoku } from "@/components/arcade/ante-up-sudoku";

export const metadata: Metadata = {
  title: "Sudoku · StackChips",
};

export default function SudokuPage() {
  return <AnteUpSudoku />;
}
