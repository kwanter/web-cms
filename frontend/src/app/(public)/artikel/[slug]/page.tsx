import { createPostDetailPage } from "../../_shared/create-post-detail-page";

const {
  default: DetailPage,
  generateMetadata,
  generateStaticParams,
} = createPostDetailPage("/artikel");

export default DetailPage;
export { generateMetadata, generateStaticParams };
