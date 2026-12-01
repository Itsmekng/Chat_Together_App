const {Users, getToken, hashPassword, comparePassword } = require("../Model/user.model.js");
const ApiError = require("../Utils/ApiError.utils.js")

const addUser = async (req , res ,next) => {

    try{
        const {full_name,email,number,password} = req.body;

        const userExist = await Users.findOne({where:{
            email
        }});

        if(userExist){
            throw new ApiError(409,"User already exist");
        }

        const hash  = await hashPassword(password);
    
        const user = await Users.create({
            full_name,email,number,password:hash
        });
        
        if(!user){
            throw new ApiError(500,"User not created");
        };

        const token = getToken(user.id, user.full_name, user.number);
    
        res.success({token,User:{id:user.id, full_name:user.full_name, number:user.number}},"User created",201)
    }catch(err){
        next(err);
    }
};

const loginUser = async (req , res ,next) => {

    try{
        const {email,number,password} = req.body;
    
        const user = await Users.findOne({
            attributes:['id','full_name','number','password'],
            where:{
                email,
                number
            }
        })

        if(!user){
            throw new ApiError(404,"User not found")
        }
        
        const passwordTrue = await comparePassword(password,user.password);

        const token = getToken(user.id , user.full_name, user.number);

        if(passwordTrue){
            res.success({token,User:{id:user.id, full_name:user.full_name, number:user.number}},"User logged",200);
        }else{
            throw new ApiError(404,"Password is incorrect");
        }
    
    }catch(err){
        next(err);
    }
};

module.exports = {
    addUser,
    loginUser
}