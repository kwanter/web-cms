"use client";

import HomepageSlideEditor from "@/components/cms/homepage-slide-editor";

// Landing target /cms/dashboard/homepage-slides is created in Packet 1G;
// until then the success navigation and the cancel link point at a deferred
// route by design (approved staged-resource pattern).
export default function NewHomepageSlidePage() {
  return <HomepageSlideEditor />;
}
