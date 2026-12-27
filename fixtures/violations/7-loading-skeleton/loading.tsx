// expect: coffee/no-loading-file
import { Frame, RowSkeleton } from "../../parts";
export default function Loading(): unknown {
  return <Frame><RowSkeleton /></Frame>;
}
