const { ChatType, ChatMessage, Users, ArchivedChat } = require("../../Model");
const { Op } = require("sequelize");

module.exports = (io, socket) => {

    socket.on("getRecentMessage", async ({ chatId, cursor }) => {
        try {
            const limit = 6;

            const recentMessages = await ChatMessage.findAll({
                attributes:['id','seenUser','UserId','status','message_type','message','createdAt'],
                where: {
                    ChatTypeId: chatId,
                    ...(cursor && {
                        createdAt: { [Op.lt]: new Date(cursor) }
                    })
                },
                include: [{ 
                    model: Users ,
                    attributes:['id','full_name']
                }],
                order: [['createdAt', 'DESC']],
                limit: limit + 1
            });

            const archivedMessages = await ArchivedChat.findAll({
                attributes:['id','seenUser','UserId','status','message_type','message','createdAt'],
                where: {
                    ChatTypeId: chatId,
                    ...(cursor && {
                        chatDate_time: { [Op.lt]: new Date(cursor) }
                    })
                },
                include: [{ 
                    model: Users,
                    attributes:['id','full_name']
                }],
                order: [['chatDate_time', 'DESC']],
                limit: limit + 1
            });

            // Make both tables use the same structure
            const activeData = recentMessages.map(message => ({
                id: message.id,
                message: message.message,
                message_type: message.message_type,
                status: message.status,
                UserId: message.UserId,
                User: message.User,
                seenUser: message.seenUser,
                createdAt: message.createdAt
            }));

            const archivedData = archivedMessages.map(message => ({
                id: message.id,
                message: message.message,
                message_type: message.message_type,
                status: message.status,
                UserId: message.UserId,
                User: message.User,
                seenUser: message.seenUser,
                createdAt: message.createdAt
            }));

            // Combine and sort
            const allMessages = [...activeData, ...archivedData]
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            const chatMessages = allMessages.slice(0, limit);

            const nextCursor = chatMessages.length
                ? chatMessages[chatMessages.length - 1].createdAt
                : null;

            const hasMore = allMessages.length > limit;
            socket.emit("getRecentMessage", {
                chatMessages,
                nextCursor,
                hasMore: hasMore
            });
        } catch (err) {
            console.log(err);
        }
    });

};