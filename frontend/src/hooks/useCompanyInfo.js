import { useEffect, useState } from 'react';
import { getCompanyInfo, subscribeCompanyInfo } from '../data/shopInfo';

export function useCompanyInfo() {
  const [companyInfo, setCompanyInfo] = useState(() => getCompanyInfo());

  useEffect(() => {
    return subscribeCompanyInfo((updated) => {
      setCompanyInfo(updated);
    });
  }, []);

  return companyInfo;
}
