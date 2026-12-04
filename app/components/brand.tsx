import Link from 'next/link';
import { Waypoints } from 'lucide-react';

export function Brand() {
  return <Link className="brand" href="/" aria-label="PInTrace home"><i><Waypoints size={19}/></i><span>PInTrace</span></Link>;
}
