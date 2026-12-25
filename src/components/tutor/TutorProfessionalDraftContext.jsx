import { createContext, useContext, useState } from 'react';
import { blankProfessionalDraft } from '@/lib/tutor-professional';
const DraftContext=createContext(null);
export function TutorProfessionalDraftProvider({children}) {
 const [draft,setDraft]=useState(blankProfessionalDraft);
 return <DraftContext.Provider value={{draft,setDraft}}>{children}</DraftContext.Provider>;
}
export function useTutorProfessionalDraft() {return useContext(DraftContext);}
