import { MdxEditor } from "@fumadocs-editor/ui";

// the frontmatter has a form of its own, and pages don't use tables
const syntax = { frontmatter: false, table: false };

export function BodyEditor({ body }: { body: string }) {
  return <MdxEditor defaultValue={body} syntax={syntax} />;
}
