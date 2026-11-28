import { EmptyView, HomeView } from "@/components/HomeView";
import { UnavailableView } from "@/components/site";
import { getGlossary, getHomeData } from "@/lib/data";
import { load, UNAVAILABLE } from "@/lib/load";

// Read on every request so a newly published version shows at once
// (TC-IMP-003); pages read in well under a second, so there is no cache to clear.
export const dynamic = "force-dynamic";

export default async function Home() {
  const loaded = await load(() => Promise.all([getHomeData(), getGlossary()]));
  if (loaded === UNAVAILABLE) {
    return <UnavailableView />;
  }
  const [data, glossary] = loaded;
  return data ? <HomeView data={data} glossary={glossary} /> : <EmptyView />;
}
