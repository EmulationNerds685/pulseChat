import { notFound } from "next/navigation";
import ShellShowcase from "./ShellShowcase";

export default function DevShellPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <ShellShowcase />;
}
