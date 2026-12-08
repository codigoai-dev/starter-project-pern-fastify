// Types for page files.
export type PageProps<Data = unknown> = { data: Data; params: Record<string, string>; user: unknown };

// A page exports `metadata`, or `meta(props)` when the title comes from its data.
export type Metadata = { title?: string; description?: string; indexable?: boolean };
