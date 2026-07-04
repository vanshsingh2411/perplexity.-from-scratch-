import type { Request, Response, NextFunction } from 'express';

import  jwt  from 'jsonwebtoken' ;

const authMiddleware = (req : Request  , res : Response  , next : NextFunction) => { 

  const token = req.get('Authorization');

  if( !token ) {
    
    return res.status(403).json({
      
         message : 'authHeader not provided'
    
    })

  }

  try { 

    const decoded = jwt.verify(token , Bun.env.JWT_SECRET! );
      
        // @ts-ignore
     console.log( "from middleware : " + decoded.userId);

     // @ts-ignore
     req.userId = decoded.userId;
     next();

  }

catch(err) {

   res.status(403).json({
         
       error : err
      
    }) 
  
  }
}

export default  authMiddleware;