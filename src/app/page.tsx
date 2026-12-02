import { redirect } from "next/navigation";
import { ScreenshotApp } from "@/components/screenshot-app";
import { requireSignedInPage } from "@/lib/server";
import { getStore } from "@/lib/store";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSignedInPage();
  if (!(await getStore())) redirect("/setup");
  const q = await searchParams;
  const shared = q.shared !== undefined && /^\d+$/.test(q.shared) ? Number(q.shared) : null;
  return (
    <ScreenshotApp
      initialOpenId={q.open ?? null}
      sharedCount={shared}
      sharePending={q.share === "pending"}
    />
  );
}
