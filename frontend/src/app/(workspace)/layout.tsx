import { requireSession } from '@/lib/auth';
import { WorkspaceNav } from './workspace-nav';
export default async function WorkspaceLayout({children}:{children:React.ReactNode}){const user=await requireSession();return <><WorkspaceNav user={user}/>{children}</>}
