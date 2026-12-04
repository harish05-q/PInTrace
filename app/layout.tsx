import type {Metadata} from 'next';
import './styles.css';
import './workspace.css';

export const metadata:Metadata={
  title:{default:'PInTrace · Payment incident intelligence',template:'%s · PInTrace'},
  description:'Reconstruct payment incidents across services and verify the cause with inspectable evidence.',
};
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body>{children}</body></html>;
}
