import AuthErrorView from "@/components/AuthErrorView";

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <AuthErrorView errorCode={error} />;
}
