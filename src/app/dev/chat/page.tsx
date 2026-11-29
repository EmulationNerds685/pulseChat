import { notFound } from "next/navigation";
import ChatShowcase from "./ChatShowcase";

export default function DevChatPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <ChatShowcase />;
}
