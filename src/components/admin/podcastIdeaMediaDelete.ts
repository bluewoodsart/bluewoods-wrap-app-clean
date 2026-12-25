type DeletableIdeaMedia = { name: string; path: string; kind: 'photo' | 'video' };
type RemoveResult = { data: unknown[] | null; error: { message: string } | null };

// Delete only the explicitly selected object in the current idea's media folder.
export function ideaMediaDeletePath(ideaId: string, item: DeletableIdeaMedia): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(ideaId) || !item.name || /[\\/]/.test(item.name) || item.name === '.' || item.name === '..') {
    throw new Error('Invalid idea media path.');
  }
  const folder = item.kind === 'video' ? 'videos' : 'photos';
  const path = `ideas/${ideaId}/${folder}/${item.name}`;
  if (item.path !== path) throw new Error('This file is not in the current episode media folder.');
  return path;
}

export async function removeIdeaMedia(
  ideaId: string,
  item: DeletableIdeaMedia,
  canDelete: boolean,
  confirmDelete: (message: string) => boolean,
  remove: (paths: string[]) => Promise<RemoveResult>,
): Promise<boolean> {
  if (!canDelete) throw new Error('Only the owner admin can delete idea media here.');
  const path = ideaMediaDeletePath(ideaId, item);
  const name = item.name.replace(/^[0-9a-f-]{36}-/i, '');
  if (!confirmDelete(`Permanently delete "${name}" from this idea media folder? This cannot be undone. Your episode and other media will remain.`)) return false;
  const { data, error } = await remove([path]);
  if (error) throw new Error(error.message);
  if (data?.length !== 1) throw new Error('The file deletion was not confirmed. Refresh the media folder and try again if it is still there.');
  return true;
}
