import type { Metadata } from "next";
import AuthErrorView from "@/components/AuthErrorView";

export const metadata: Metadata = {
  title: "Authentication Error",
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <AuthErrorView errorCode={error} />;
}
