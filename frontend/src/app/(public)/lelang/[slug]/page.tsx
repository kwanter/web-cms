import { createPostDetailPage } from "../../_shared/create-post-detail-page";

const {
  default: DetailPage,
  generateMetadata,
  generateStaticParams,
} = createPostDetailPage("/lelang");

export default DetailPage;
export { generateMetadata, generateStaticParams };
