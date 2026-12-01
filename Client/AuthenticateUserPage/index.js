async function HandleSignUp(event){
    event.preventDefault();

    full_name = event.target.FullName.value,
    email = event.target.Email.value,
    number = event.target.PhoneNumber.value,
    password = event.target.Password.value

    await axios.post("http://localhost:3000/api/v1/user/addUser",{full_name,email,number,password}).then((response) => {
        localStorage.setItem('token',JSON.stringify(response.data.data.token));
        localStorage.setItem('User',JSON.stringify(response.data.data.User));
        alert("User created successfully");
        window.location.href = '/index.html';
    }).catch((err) => {
        if(err.response.data.message == "User already exist"){
            alert('User already exist');
            window.location.href = '/AuthenticateUserPage/signIn.html';
            return true
        };
        if(err.response.data.message == "Validation error"){
            alert('User details must be unique !')
            return true
        };
        if(err.response.data.message == "User not created"){
            alert("User not created !");
            return true
        }
        alert(err.response.data.message);
    });

    event.target.reset();
    return true
}

async function HandleSignIn(event){
    event.preventDefault();

    email = event.target.Email.value,
    number = event.target.PhoneNumber.value,
    password = event.target.Password.value

    await axios.post("http://localhost:3000/api/v1/user/loginUser",{email,number,password}).then((response) => {
        localStorage.setItem('token',JSON.stringify(response.data.data.token));
        localStorage.setItem('User',JSON.stringify(response.data.data.User));
        alert("Login Success");
        window.location.href = '/index.html';
    }).catch((err) => {
        alert(err.response.data.message);
    });

    event.target.reset();
    return true
}