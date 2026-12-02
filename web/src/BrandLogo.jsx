import React from 'react'
import header from '../../branding/masters/header.png'

export function BrandLogo({alt='MamboOJ'}){
  return <img src={header} width="800" height="600" alt={alt}/>
}
