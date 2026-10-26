import {
  mapGallerySection,
  mapHeroSection,
  mapIntegrationsSection,
  mapMaklumatSection,
  mapSidebarSection,
  mapStatisticsSection,
  mapSurveySidebar,
  mapTopicTabsSection,
} from "./home-sections";
import { mapHomepageSliderSection } from "./homepage-slider";
import { mapHomepageKetuaGreeting } from "./shared";


import type { ApiHomepageResponse, ApiPost, HomeScreenData } from "@/lib/cms-types";

export {
  mapSurveySidebar,
  type SurveysSection,
} from "./home-sections";

/**
 * Maps homepage API response to the Home screen view model.
 *
 * Composition only: each Homepage Payload section (CONTEXT.md) is mapped by
 * its own function in ./home-sections; this function assembles the sections
 * plus the settings passthroughs into the HomeScreenData the screen renders.
 *
 * @param homepage - Homepage API response
 * @param maklumatPosts - Optional pre-fetched maklumat posts
 * @returns Home screen data structured for the landing page components
 */
export function mapHomeScreenData(
  homepage: ApiHomepageResponse | null,
  maklumatPosts?: ApiPost[],
): HomeScreenData {
  const settings = homepage?.settings;

  const surveys = mapSurveySidebar(homepage);
  const sidebar = mapSidebarSection(homepage, settings, surveys);

  return {
    // SK-127: the service grid shows every configured quick link (view-only;
    // the wire shape is unchanged). mapHeroSection's own default cap of 6
    // stays intact for the legacy carousel contract.
    ...mapHeroSection(homepage, { applicationSlideLimit: "all" }),
    homepageSlider: mapHomepageSliderSection(homepage),
    ...sidebar,
    surveyFormUrl: surveys.formUrl,
    ...mapTopicTabsSection(homepage),
    ...mapStatisticsSection(homepage),
    ...mapGallerySection(homepage),
    ...mapIntegrationsSection(homepage),
    settings: settings ?? {},
    ...mapMaklumatSection(settings, maklumatPosts),
    ketuaGreeting: mapHomepageKetuaGreeting(settings),
  };
}
