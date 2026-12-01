const { v4 } = require('uuid');
const { Users, ChatMember, ChatType, ChatMessage } = require('../Model');
const { Op, where, Sequelize } = require('sequelize');
const ApiError = require('../Utils/ApiError.utils');
const getAiResponse = require('../Services/gemini.services');
const { job, CronJobByCall} = require('../CronJob/ArchivedChat');

const newChat = async (req , res , next) => {

    try{    
        const userId = req.userDetails.userId;

        const { receiverNumber } = req.body;

        if(!receiverNumber){
            throw new ApiError(400,"Receiver number cannot be not null !")
        }

        const receiver = await Users.findOne({
            where:{
                number: receiverNumber
            }
        });

        if(!receiver){
            throw new ApiError(409,"User not found !")
        }

        if(userId == receiver.id){
            throw new ApiError(409,"Self chat is not available !");
        }

        const existingChat = await ChatMember.findOne({
            attributes: ["ChatTypeId"],
            where: {
                UserId: {
                [Op.in]: [userId, receiver.id]
                }
            },
            group: ["ChatTypeId"],
            having: Sequelize.literal("COUNT(DISTINCT ChatMember.UserId) = 2"),
            include: [{
                model: ChatType,
                as: "ChatType",
                where: {
                    chatType: "personal"
                },
                attributes: []
            }]
        });

        if(existingChat){
            return res.success(existingChat.ChatTypeId,"Chat Existed !",200)
        }

        const newChat = await ChatType.create({
            UserId: userId
        });

        await ChatMember.bulkCreate([
            {
                UserId: userId,
                ChatTypeId: newChat.id
            },
            {
                UserId: receiver.id,
                ChatTypeId: newChat.id
            }
        ]);

        return res.success(newChat.id,"Chat created",201);

    }catch(err){
        next(err);
    }
};

const newGroup = async (req , res , next) => {

    try{
        const {groupName , member} = req.body;

        if(!groupName){
            throw new ApiError(400,"Group name is required !");
        };
        if(!member){
            throw new ApiError(400,"Need member details for group creation !");
        }

        const newGroup = await ChatType.create({
            chattype: "group",
            chatName:groupName,
            UserId:req.userDetails.userId,
            chatType:"group"
        });
    
        const chatMembersData = [
            ...member.map((userId) => ({ ChatTypeId: newGroup.id, UserId: userId })),
            { ChatTypeId: newGroup.id, UserId: req.userDetails.userId }
        ];

        await ChatMember.bulkCreate(chatMembersData);
    
        res.success(newGroup,"Group created",201);
    }catch(err){
        next(err);
    }

}

const checkUserByNumber = async(req , res, next) => {
    try{

        const { receiverNumber } = req.body;
        if(receiverNumber == req.userDetails.userNumber){
            throw new ApiError(409,"You cannot add yourself to the group. Please choose another user.");
        };

        const existedUser = await Users.findOne({
            attributes:['id','number'],
            where:{
                number: receiverNumber
            }
        });
        
        if(!existedUser){
            throw new ApiError(409,"User not found");
        }
        
        res.success(existedUser,"User found",200);
    }catch(err){
        next(err);
    }

}

const sendMessage = async(req , res , next) => {
    try{
        const {senderId, message, personalChatId} = req.body;
    
        await chatMessage.create({
            UserId:senderId,
            message,
            personalChatId
        });
    
        res.success(null,"success",201);
    }catch(err){
        next(err);
    }
}

const getMessage = async (req , res, next) => {

    try{
        const { personalChatId } = req.body;
    
        const getMessage = await chatMessage.findAll({ 
            where: { personalChatId }, 
            order: [ ['createdAt', 'DESC'] ], 
            limit: 10 
        });
    
        if(!getMessage){
            throw new ApiError(404,"not chat found");
        }
    
        return res.success(getMessage,"success",200);
    }catch(err){
        next(err);
    };
}

const getReceiverDetails = async (req , res , next) => {
    try{

        const { chatId } = req.body; 
        const userId = req.userDetails.userId;

        const chatType = await ChatType.findOne({
            attributes:['chatName','chatType'],
            where:{
                id:chatId
            }
        });

        let receiverDetails;
        
        if(chatType.chatType == "personal"){
            receiverDetails = await ChatMember.findOne({
                where: {
                    ChatTypeId: chatId,
                    UserId: {
                        [Op.ne]: userId
                    }
                },
                include: [{
                    model: Users,
                    attributes:['id','full_name']
                }]
            });
        }else{
            receiverDetails = await ChatMember.findAll({
                where: {
                    ChatTypeId: chatId
                },
                include: [{
                    model: Users,
                    attributes:['id','full_name']
                }]
            });
        }
        
        return res.success({receiverDetails ,chatType},"data fetch !",200);
    }catch(err){
        next(err);
    }

};

const AISuggestion = async (req , res , next) => {

    try{  
        const { userId ,chatId } = req.body;

        const senderId = req.userDetails.userId;

        const userChat = await ChatMessage.findAll({
            attributes: ["message", "message_type", "createdAt"],
            where: { UserId: userId, ChatTypeId: chatId},
            order: [["createdAt", "DESC"]],
            limit: 5
        });

        const senderChat = await ChatMessage.findAll({
            attributes: ["message", "message_type", "createdAt"],
            where: { UserId: senderId, ChatTypeId: chatId },
            order: [["createdAt", "DESC"]],
            limit: 5
        });

        const conversationHistory = [...userChat, ...senderChat]
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));


        const prompt = `
            You are an AI smart message assistant.

            YOUR ROLE:
            Help the logged-in user generate their next message
            in an ongoing conversation.

            USER IDENTIFICATION:
            - senderChat = Messages sent by the logged-in user.
            - userChat = Messages received from the other person.

            TASK:
            Generate exactly 3 natural message suggestions for
            the LOGGED-IN USER.

            MESSAGE CONTEXT:
            - The latest message sent by the logged-in user is
            the starting point for generating suggestions.
            - Understand what the logged-in user is talking about.
            - Use the other person's previous messages to understand
            the conversation context.
            - Generate possible follow-up messages that the
            logged-in user could send next.
            - Never generate messages from the other person's perspective.

            PERSONALIZATION:
            - Learn writing style from senderChat.
            - Match the logged-in user's tone, vocabulary,
            message length and emoji usage.
            - Use userChat only for conversation context.

            RULES:
            1. Generate exactly 3 suggestions.
            2. Suggestions must be from the logged-in user's perspective.
            3. Keep replies short and conversational.
            4. Make all 3 suggestions meaningfully different.
            5. Do not repeat the latest message.
            6. Do not invent facts or make commitments.
            7. If the conversation is about planning something,
            generate relevant follow-up messages.
            8. Return ONLY a valid JSON array of 3 strings.
            9. No markdown or explanations.

            LATEST MESSAGE SENT BY LOGGED-IN USER:
            ${JSON.stringify(senderChat[0] || null)}

            OTHER PERSON'S MESSAGES:
            ${JSON.stringify(userChat)}

            LOGGED-IN USER'S PREVIOUS MESSAGES ALSO CHECK MESSAGE STYLE:
            ${JSON.stringify(senderChat)}

            FULL CONVERSATION:
            ${JSON.stringify(conversationHistory)}

            OUTPUT FORMAT:
            [
                "What time should we go?",
                "Let's book the tickets soon!",
                "Which seats would you prefer?"
            ]`;
        
        const response = await getAiResponse(prompt);
        
        if(!response?.output_text){
            throw new ApiError(500,"Something went wrong !!!");
        }
        
        return res.success(response.output_text,"Get reply",200);
    }catch(err){
        next(err);
    }

}

const AIWordSuggestion = async (req , res , next) => {
    try{    
        const { text, userId ,chatId } = req.body;

        const senderId = req.userDetails.userId;

        const userChat = await ChatMessage.findAll({
            attributes: ["message", "message_type", "createdAt"],
            where: { UserId: userId, ChatTypeId: chatId},
            order: [["createdAt", "DESC"]],
            limit: 5
        });

        const senderChat = await ChatMessage.findAll({
            attributes: ["message", "message_type", "createdAt"],
            where: { UserId: senderId, ChatTypeId: chatId },
            order: [["createdAt", "DESC"]],
            limit: 5
        });

        const conversationHistory = [...userChat, ...senderChat]
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

        const prompt = `You are an AI predictive typing assistant for a chat application.
        Your task is to analyze the user's partially typed message along with the latest incoming message and conversation history, then suggest exactly 3 natural and relevant next words or short phrases that could logically continue the user's message.
        INPUT TEXT:
        "${text}"

        LATEST INCOMING MESSAGE:
        ${JSON.stringify(senderChat[0] || null)}

        CONVERSATION HISTORY:
        ${JSON.stringify(conversationHistory)}

        Rules:
        1. Generate exactly 3 different suggestions.
        2. Suggestions must naturally continue the user's existing text.
        3. Keep suggestions short (1–5 words).
        4. Understand the context and intent of the user's partially typed message.
        5. Use the latest incoming message to understand what the user might be responding to.
        6. Use conversation history to understand the overall discussion and maintain context.
        7. Prioritize the user's current typed text over older conversation messages.
        8. Avoid repeating words or phrases already present in the input.
        9. Suggestions should sound like something a real person would type in a chat.
        10. Adapt to the user's tone (casual, formal, friendly, professional, etc.).
        11. Do not generate complete unrelated sentences.
        12. Do not simply copy sentences from the incoming message or conversation history.
        13. If conversation context is unavailable, generate suggestions based on the input text alone.
        14. Return ONLY a valid JSON array containing exactly 3 strings.
        15. Do not include explanations, markdown, or any additional text.

        Example:
        Input text: "Let's meet at"

        Output:
        ["5 pm", "the office", "tomorrow"]`;

        const response = await getAiResponse(prompt);
        
        if(!response?.output_text){
            throw new ApiError(500,"Something went wrong !!!");
        }
        
        return res.success(response.output_text,"Get reply",200);
    }catch(err){
        next(err);
    }
};

const startCronJob = (req , res , next) => {
    CronJobByCall();
    res.success(null,"CronJob end",200);
}

module.exports = {
    newChat, sendMessage, getMessage, getReceiverDetails, AISuggestion, AIWordSuggestion, startCronJob, checkUserByNumber, newGroup
}